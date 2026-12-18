import fs from "node:fs";
import path from "node:path";
import { app, dialog, net, shell, type BrowserWindow } from "electron";
import { isNewer } from "./version.js";

// "Ny version finns": asks GitHub for the latest published release (drafts
// and pre-releases never count) at most once a day, and points the user to
// its page. Nothing is downloaded or installed automatically: the app isn't
// signed, so updating is the same manual step as installing. This is the
// app's only connection to the internet, and it can be switched off in the
// Hjälp menu.

const REPO = "socawi-ai/elevdokumentation";
const RELEASES_PAGE = `https://github.com/${REPO}/releases`;
// Overridable for tests only.
const LATEST_URL = process.env.ELEVDOKUMENTATION_UPDATE_URL ?? `https://api.github.com/repos/${REPO}/releases/latest`;
const CHECK_INTERVAL_MS = 24 * 60 * 60 * 1000;

interface UpdateState {
  autoCheck: boolean;
  lastCheck: number;
  skippedVersion: string | null;
}

export interface Release {
  version: string;
  url: string;
}

export class UpdateChecker {
  private state: UpdateState;

  constructor(
    private readonly stateFile: string,
    private readonly log: (message: string) => void,
  ) {
    this.state = { autoCheck: true, lastCheck: 0, skippedVersion: null };
    try {
      this.state = { ...this.state, ...JSON.parse(fs.readFileSync(stateFile, "utf8")) };
    } catch {
      // First run, or an unreadable file: defaults.
    }
  }

  get autoCheck(): boolean {
    return this.state.autoCheck;
  }

  setAutoCheck(on: boolean): void {
    this.state.autoCheck = on;
    this.save();
  }

  private save(): void {
    try {
      fs.mkdirSync(path.dirname(this.stateFile), { recursive: true });
      fs.writeFileSync(this.stateFile, JSON.stringify(this.state));
    } catch {
      // Not worth bothering the user about.
    }
  }

  // null when nothing has been published yet.
  private async fetchLatest(): Promise<Release | null> {
    const res = await net.fetch(LATEST_URL, {
      headers: { Accept: "application/vnd.github+json", "User-Agent": `Elevdokumentation/${app.getVersion()}` },
      signal: AbortSignal.timeout(15_000),
    });
    if (res.status === 404) return null;
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const body = (await res.json()) as { tag_name?: unknown; html_url?: unknown };
    const version = typeof body.tag_name === "string" ? body.tag_name.replace(/^v/, "") : "";
    // Only ever open the project's own release pages.
    const url =
      typeof body.html_url === "string" && body.html_url.startsWith(`${RELEASES_PAGE}/`) ? body.html_url : RELEASES_PAGE;
    return { version, url };
  }

  // Automatic check: at most once a day, silent unless there is something new
  // that the user hasn't chosen to skip.
  async checkInBackground(window: BrowserWindow | null): Promise<void> {
    if (!this.state.autoCheck || Date.now() - this.state.lastCheck < CHECK_INTERVAL_MS) return;
    try {
      const latest = await this.fetchLatest();
      this.state.lastCheck = Date.now();
      this.save();
      this.log(`Update check: latest release ${latest?.version ?? "none"}, running ${app.getVersion()}`);
      if (latest && isNewer(latest.version, app.getVersion()) && latest.version !== this.state.skippedVersion) {
        await this.offer(window, latest);
      }
    } catch (err) {
      // Offline, rate-limited, ...: try again at the next start.
      this.log(`Update check failed: ${err instanceof Error ? err.message : err}`);
    }
  }

  // "Sök efter uppdateringar" in the menu: always answers.
  async checkNow(window: BrowserWindow | null): Promise<void> {
    let latest: Release | null;
    try {
      latest = await this.fetchLatest();
    } catch (err) {
      this.log(`Update check failed: ${err instanceof Error ? err.message : err}`);
      await this.message(window, "Kunde inte söka efter uppdateringar", "Kontrollera internetanslutningen och försök igen.");
      return;
    }
    this.state.lastCheck = Date.now();
    this.save();
    if (latest && isNewer(latest.version, app.getVersion())) {
      await this.offer(window, latest);
    } else {
      await this.message(window, "Du har den senaste versionen", `Elevdokumentation ${app.getVersion()} är den senaste versionen.`);
    }
  }

  private async offer(window: BrowserWindow | null, latest: Release): Promise<void> {
    this.log(`Offering update to ${latest.version}`);
    const options = {
      type: "info" as const,
      title: "Ny version",
      message: `Elevdokumentation ${latest.version} finns`,
      detail:
        `Du har version ${app.getVersion()}. Ladda ner den nya versionen och installera den som förra gången — ` +
        "dina elever och all annan data finns kvar.",
      buttons: ["Ladda ner", "Påminn senare", "Hoppa över den här versionen"],
      defaultId: 0,
      cancelId: 1,
    };
    const { response } = window ? await dialog.showMessageBox(window, options) : await dialog.showMessageBox(options);
    if (response === 0) void shell.openExternal(latest.url);
    if (response === 2) {
      this.state.skippedVersion = latest.version;
      this.save();
    }
  }

  private async message(window: BrowserWindow | null, message: string, detail: string): Promise<void> {
    const options = { type: "info" as const, title: "Uppdateringar", message, detail, buttons: ["OK"] };
    if (window) await dialog.showMessageBox(window, options);
    else await dialog.showMessageBox(options);
  }
}
