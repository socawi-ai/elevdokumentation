import fs from "node:fs";
import path from "node:path";
import { app, type BrowserWindow } from "electron";

// `--smoke-test`: the release workflow starts each packaged app this way on
// its own OS. It runs against a throwaway data folder, exercises the real
// window, backend and PDF rendering, prints PASSED/FAILED and exits.

export const isSmokeTest = process.argv.includes("--smoke-test");

const TIMEOUT_MS = 90_000;

function finish(ok: boolean, detail: string): void {
  process.stdout.write(`SMOKE TEST ${ok ? "PASSED" : "FAILED"}: ${detail}\n`);
  app.exit(ok ? 0 : 1);
}

export function runSmokeTest(window: BrowserWindow, serverUrl: string, dataDir: string): void {
  setTimeout(() => finish(false, "timed out"), TIMEOUT_MS).unref();
  window.webContents.once("did-fail-load", (_e, code, description) => finish(false, `page failed to load: ${code} ${description}`));
  window.webContents.once("did-finish-load", async () => {
    try {
      // In the page: the real UI renders, and the API and PDFs work with the
      // window's own credentials.
      const page = (await window.webContents.executeJavaScript(`(async () => {
        for (let i = 0; i < 100 && !document.querySelector("h1"); i++) await new Promise((r) => setTimeout(r, 100));
        const heading = document.querySelector("h1")?.textContent ?? "";
        const health = await fetch("/api/health").then((r) => r.json());
        const student = await fetch("/api/students", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ firstName: "Test", lastName: "Testsson", group: "TE1" }),
        }).then((r) => r.json());
        const pdf = new Uint8Array(await fetch("/api/students/" + student.id + "/pdf").then((r) => r.arrayBuffer()));
        return { heading, health: health.status, pdf: String.fromCharCode(...pdf.slice(0, 5)), pdfBytes: pdf.length };
      })()`)) as { heading: string; health: string; pdf: string; pdfBytes: number };

      // From outside the window: refused.
      const outsider = (await fetch(`${serverUrl}/api/students`)).status;

      const problems = [
        page.heading !== "Elever" && `heading was "${page.heading}"`,
        page.health !== "ok" && `health was ${page.health}`,
        page.pdf !== "%PDF-" && "student PDF is not a PDF",
        outsider !== 403 && `request without the app's secret got ${outsider}, expected 403`,
      ].filter(Boolean);
      // The daily backup is written in the background right after start.
      for (let i = 0; i < 50 && !fs.existsSync(path.join(dataDir, "backups")); i++) await new Promise((r) => setTimeout(r, 100));
      const backups = fs.existsSync(path.join(dataDir, "backups")) ? fs.readdirSync(path.join(dataDir, "backups")) : [];
      if (!backups.some((f) => f.startsWith("auto-") && f.endsWith(".json"))) problems.push("no daily backup written");

      finish(
        problems.length === 0,
        problems.length === 0
          ? `UI rendered, API ok, ${page.pdfBytes}-byte PDF, outsiders refused, backup written (Electron ${process.versions.electron}, ${process.platform}-${process.arch})`
          : problems.join("; "),
      );
    } catch (err) {
      finish(false, err instanceof Error ? err.message : String(err));
    }
  });
}
