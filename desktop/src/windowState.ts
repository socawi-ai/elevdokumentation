import fs from "node:fs";
import path from "node:path";
import { screen, type BrowserWindow, type Rectangle } from "electron";

// Remembers the main window's size and position between launches.

interface WindowState {
  bounds: Rectangle;
  maximized: boolean;
}

const DEFAULT_SIZE = { width: 1280, height: 860 };

export function loadWindowState(file: string): { bounds: Partial<Rectangle>; maximized: boolean } {
  try {
    const state = JSON.parse(fs.readFileSync(file, "utf8")) as WindowState;
    const { x, y, width, height } = state.bounds;
    // Only reuse the position if it is still on a connected screen (a
    // laptop that was docked to a second monitor may not be any more).
    const visible = screen.getAllDisplays().some(({ workArea: a }) =>
      x + 100 > a.x && x + 100 < a.x + a.width && y + 50 > a.y && y + 50 < a.y + a.height,
    );
    return { bounds: visible ? state.bounds : { width, height }, maximized: state.maximized };
  } catch {
    return { bounds: DEFAULT_SIZE, maximized: false };
  }
}

export function trackWindowState(window: BrowserWindow, file: string): void {
  const save = () => {
    const state: WindowState = { bounds: window.getNormalBounds(), maximized: window.isMaximized() };
    try {
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(file, JSON.stringify(state));
    } catch {
      // Not worth bothering the user about.
    }
  };
  window.on("close", save);
}
