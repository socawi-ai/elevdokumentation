import { app, BrowserWindow, dialog, Menu, shell, type MenuItemConstructorOptions } from "electron";
import type { UpdateChecker } from "./updates.js";

// Swedish menus. Roles give the standard behaviour and shortcuts; labels are
// set explicitly because Electron would otherwise use English ones.

const PROJECT_URL = "https://github.com/socawi-ai/elevdokumentation";

export function buildMenu(paths: { dataDir: string; backupsDir: string }, updates: UpdateChecker): void {
  const isMac = process.platform === "darwin";
  const name = app.getName();

  const about = () =>
    dialog.showMessageBox({
      type: "info",
      title: `Om ${name}`,
      message: `${name} ${app.getVersion()}`,
      detail:
        "Dokumentation av elevers uppgifter, betyg och anteckningar.\n\n" +
        `All data sparas bara på den här datorn, i:\n${paths.dataDir}\n\n` +
        "Fri programvara under licensen AGPL-3.0.",
      buttons: ["OK"],
    });

  const template: MenuItemConstructorOptions[] = [
    ...(isMac
      ? [
          {
            label: name,
            submenu: [
              { label: `Om ${name}`, click: about },
              { type: "separator" },
              { role: "hide", label: `Göm ${name}` },
              { role: "hideOthers", label: "Göm övriga" },
              { role: "unhide", label: "Visa alla" },
              { type: "separator" },
              { role: "quit", label: `Avsluta ${name}` },
            ],
          } satisfies MenuItemConstructorOptions,
        ]
      : []),
    {
      label: "Arkiv",
      submenu: [
        { label: "Öppna mappen med data", click: () => shell.openPath(paths.dataDir) },
        { label: "Öppna mappen med säkerhetskopior", click: () => shell.openPath(paths.backupsDir) },
        ...(isMac ? [] : ([{ type: "separator" }, { role: "quit", label: "Avsluta" }] as MenuItemConstructorOptions[])),
      ],
    },
    {
      label: "Redigera",
      submenu: [
        { role: "undo", label: "Ångra" },
        { role: "redo", label: "Gör om" },
        { type: "separator" },
        { role: "cut", label: "Klipp ut" },
        { role: "copy", label: "Kopiera" },
        { role: "paste", label: "Klistra in" },
        { role: "selectAll", label: "Markera allt" },
      ],
    },
    {
      label: "Visa",
      submenu: [
        { role: "reload", label: "Ladda om" },
        { type: "separator" },
        { role: "zoomIn", label: "Zooma in" },
        { role: "zoomOut", label: "Zooma ut" },
        { role: "resetZoom", label: "Återställ zoom" },
        { type: "separator" },
        { role: "togglefullscreen", label: "Helskärm" },
        ...(app.isPackaged ? [] : ([{ role: "toggleDevTools", label: "Utvecklarverktyg" }] as MenuItemConstructorOptions[])),
      ],
    },
    ...(isMac
      ? [
          {
            label: "Fönster",
            submenu: [
              { role: "minimize", label: "Minimera" },
              { role: "zoom", label: "Zooma" },
              { role: "close", label: "Stäng fönster" },
            ],
          } satisfies MenuItemConstructorOptions,
        ]
      : []),
    {
      label: "Hjälp",
      submenu: [
        ...(isMac ? [] : ([{ label: `Om ${name}`, click: about }, { type: "separator" }] as MenuItemConstructorOptions[])),
        {
          label: "Sök efter uppdateringar…",
          click: () => updates.checkNow(BrowserWindow.getFocusedWindow()),
        },
        {
          label: "Sök efter uppdateringar automatiskt",
          type: "checkbox",
          checked: updates.autoCheck,
          click: (item) => updates.setAutoCheck(item.checked),
        },
        { type: "separator" },
        { label: "Projektets webbsida", click: () => shell.openExternal(PROJECT_URL) },
      ],
    },
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}
