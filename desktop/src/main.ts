import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { app, BrowserWindow, dialog, nativeTheme, session, shell, type WebContents } from "electron";
import { loadBackend, type RunningServer } from "./backend.js";
import { backupsDir, runDailyBackup } from "./autoBackup.js";
import { buildMenu } from "./menu.js";
import { isSmokeTest, runSmokeTest } from "./smokeTest.js";
import { UpdateChecker } from "./updates.js";
import { loadWindowState, trackWindowState } from "./windowState.js";

// Elevdokumentation as a desktop app: runs the same backend as the server
// version inside this process, on 127.0.0.1 with a per-launch secret, and
// shows it in a window. All data stays in this computer's user-data folder.

const appDir = path.dirname(fileURLToPath(import.meta.url));
app.setName("Elevdokumentation");
// A smoke test never touches the real data (see smokeTest.ts).
if (isSmokeTest) app.setPath("userData", fs.mkdtempSync(path.join(os.tmpdir(), "elevdokumentation-smoke-")));

const userData = app.getPath("userData");
const dataDir = path.join(userData, "data");
const logFile = path.join(userData, "logs", "main.log");

function log(message: string): void {
  const line = `${new Date().toISOString()} ${message}\n`;
  process.stdout.write(line);
  try {
    fs.mkdirSync(path.dirname(logFile), { recursive: true });
    fs.appendFileSync(logFile, line);
  } catch {
    // Logging must never stop the app.
  }
}

let server: RunningServer | null = null;
let mainWindow: BrowserWindow | null = null;

const SAFE_WEB_PREFERENCES = { contextIsolation: true, sandbox: true, nodeIntegration: false, spellcheck: true };

function isAppUrl(url: string): boolean {
  return server !== null && (url === server.url || url.startsWith(`${server.url}/`));
}

function openExternally(url: string): void {
  if (/^https?:\/\//.test(url)) void shell.openExternal(url);
}

// PDFs open in their own window (with the built-in viewer's Save and Print);
// anything outside the app opens in the normal web browser.
function guardContents(contents: WebContents): void {
  contents.setWindowOpenHandler(({ url }) => {
    if (!isAppUrl(url)) {
      openExternally(url);
      return { action: "deny" };
    }
    return {
      action: "allow",
      overrideBrowserWindowOptions: {
        width: 960,
        height: 1100,
        autoHideMenuBar: true,
        backgroundColor: nativeTheme.shouldUseDarkColors ? "#1b1f1c" : "#f5f7f5",
        webPreferences: SAFE_WEB_PREFERENCES,
      },
    };
  });
  contents.on("will-navigate", (event, url) => {
    if (!isAppUrl(url)) {
      event.preventDefault();
      openExternally(url);
    }
  });
}

function createMainWindow(url: string): void {
  const stateFile = path.join(userData, "window-state.json");
  const state = loadWindowState(stateFile);
  mainWindow = new BrowserWindow({
    ...state.bounds,
    minWidth: 900,
    minHeight: 600,
    title: "Elevdokumentation",
    show: false,
    backgroundColor: nativeTheme.shouldUseDarkColors ? "#1b1f1c" : "#f5f7f5",
    // Mac takes the icon from the app bundle.
    ...(process.platform === "darwin" ? {} : { icon: path.join(appDir, "icon.png") }),
    webPreferences: SAFE_WEB_PREFERENCES,
  });
  if (state.maximized) mainWindow.maximize();
  trackWindowState(mainWindow, stateFile);
  mainWindow.once("ready-to-show", () => mainWindow?.show());
  mainWindow.on("closed", () => (mainWindow = null));
  void mainWindow.loadURL(url);
}

async function start(): Promise<void> {
  log(`Starting ${app.getName()} ${app.getVersion()} (Electron ${process.versions.electron})`);
  const backend = await loadBackend(appDir);
  const token = crypto.randomBytes(32).toString("hex");
  server = await backend.startServer({
    databaseFile: path.join(dataDir, "studentracker.db"),
    port: 0,
    host: "127.0.0.1",
    frontendDist: backend.frontendDist,
    migrationsDir: backend.migrationsDir,
    appToken: token,
    log,
  });
  // A session cookie (not saved to disk), sent with every request from the
  // app's windows, downloads and PDF viewer — and from nothing else.
  await session.defaultSession.cookies.set({
    url: server.url,
    name: "app_token",
    value: token,
    httpOnly: true,
    sameSite: "strict",
  });
  try {
    session.defaultSession.setSpellCheckerLanguages(["sv-SE"]);
  } catch {
    // macOS uses the system's languages; elsewhere Swedish may be missing.
  }

  const updates = new UpdateChecker(path.join(userData, "updates.json"), log);
  buildMenu({ dataDir, backupsDir: backupsDir(dataDir) }, updates);
  createMainWindow(server.url);
  if (isSmokeTest && mainWindow) runSmokeTest(mainWindow, server.url, dataDir);
  // A little after start, so the window is up first; never in a smoke test.
  else setTimeout(() => void updates.checkInBackground(mainWindow), 5000);

  const backup = () =>
    runDailyBackup(dataDir, backend.exportBackup)
      .then((file) => file && log(`Daily backup saved: ${file}`))
      .catch((err) => log(`Daily backup failed: ${err instanceof Error ? err.message : err}`));
  void backup();
  // Also for those who leave the app open for days.
  setInterval(backup, 60 * 60 * 1000).unref();
}

if (!app.requestSingleInstanceLock()) {
  // Already running: that instance shows its window (below) and this one ends.
  app.quit();
} else {
  app.on("second-instance", () => {
    if (!mainWindow) return;
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.focus();
  });
  app.on("web-contents-created", (_event, contents) => guardContents(contents));
  app.on("window-all-closed", () => app.quit());
  app.on("activate", () => {
    if (!mainWindow && server) createMainWindow(server.url);
  });
  app.on("will-quit", () => {
    void server?.close();
  });

  app.whenReady().then(() =>
    start().catch((err: unknown) => {
      const message = err instanceof Error ? err.message : String(err);
      log(`Startup failed: ${message}`);
      // Migration errors carry a Swedish explanation (backend/src/migrate.ts).
      const userMessage = (err as { userMessage?: string }).userMessage ?? "Ett oväntat fel inträffade.";
      if (isSmokeTest) process.stdout.write(`SMOKE TEST FAILED: ${message}\n`);
      else
        dialog.showErrorBox(
          "Elevdokumentation kunde inte starta",
          `${userMessage}\n\nIngen data har ändrats. Mer information finns i loggen:\n${logFile}`,
        );
      app.exit(1);
    }),
  );
}
