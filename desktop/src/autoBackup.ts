import fs from "node:fs/promises";
import path from "node:path";

// A copy of all data once a day, in the same format as Inställningar →
// Exportera, so any of them can be imported back. Student data lives only on
// this computer, so this is the safety net against mistakes; it is no
// substitute for copies elsewhere (the folder is reachable from the menu).

const KEEP = 30;
const PREFIX = "auto-";

export function backupsDir(dataDir: string): string {
  return path.join(dataDir, "backups");
}

export async function runDailyBackup(dataDir: string, exportBackup: () => Promise<unknown>): Promise<string | null> {
  const dir = backupsDir(dataDir);
  await fs.mkdir(dir, { recursive: true });
  const today = new Date().toLocaleDateString("sv-SE"); // YYYY-MM-DD, local time
  const file = path.join(dir, `${PREFIX}${today}.json`);
  const existing = await fs.readdir(dir);
  if (existing.includes(path.basename(file))) return null;

  // Written under a temporary name first, so a crash never leaves a
  // half-written file that looks like a good backup.
  await fs.writeFile(`${file}.tmp`, JSON.stringify(await exportBackup()), { mode: 0o600 });
  await fs.rename(`${file}.tmp`, file);

  const old = existing
    .filter((f) => f.startsWith(PREFIX) && f.endsWith(".json"))
    .sort()
    .slice(0, -(KEEP - 1));
  await Promise.all(old.map((f) => fs.rm(path.join(dir, f))));
  return file;
}
