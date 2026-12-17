import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import Database from "better-sqlite3";

// Applies prisma/migrations at startup without the Prisma CLI, so the app
// (Docker image, desktop app) doesn't need to ship it. Progress is recorded
// in Prisma's own _prisma_migrations table, in Prisma's format, so databases
// migrated by `prisma migrate deploy` and by this runner are interchangeable
// and `prisma migrate dev/status` keeps working in development.

const MIGRATIONS_TABLE = `CREATE TABLE IF NOT EXISTS "_prisma_migrations" (
    "id"                    TEXT PRIMARY KEY NOT NULL,
    "checksum"              TEXT NOT NULL,
    "finished_at"           DATETIME,
    "migration_name"        TEXT NOT NULL,
    "logs"                  TEXT,
    "rolled_back_at"        DATETIME,
    "started_at"            DATETIME NOT NULL DEFAULT current_timestamp,
    "applied_steps_count"   INTEGER UNSIGNED NOT NULL DEFAULT 0
)`;

interface MigrationRow {
  migration_name: string;
  checksum: string;
  finished_at: number | null;
  rolled_back_at: number | null;
}

// `message` is for logs; `userMessage` is Swedish, for the desktop app's
// error dialog.
export class MigrationError extends Error {
  constructor(
    message: string,
    readonly userMessage: string,
  ) {
    super(message);
  }
}

function localMigrations(migrationsDir: string): { name: string; sql: string; checksum: string }[] {
  return fs
    .readdirSync(migrationsDir, { withFileTypes: true })
    .filter((d) => d.isDirectory() && fs.existsSync(path.join(migrationsDir, d.name, "migration.sql")))
    .map((d) => d.name)
    .sort()
    .map((name) => {
      const sql = fs.readFileSync(path.join(migrationsDir, name, "migration.sql"));
      return { name, sql: sql.toString("utf8"), checksum: crypto.createHash("sha256").update(sql).digest("hex") };
    });
}

export function runMigrations(
  databaseFile: string,
  migrationsDir: string,
  log: (message: string) => void = console.log,
): string[] {
  fs.mkdirSync(path.dirname(databaseFile), { recursive: true });
  const db = new Database(databaseFile);
  try {
    db.exec(MIGRATIONS_TABLE);
    const rows = db
      .prepare("SELECT migration_name, checksum, finished_at, rolled_back_at FROM _prisma_migrations")
      .all() as MigrationRow[];
    const live = rows.filter((r) => r.rolled_back_at === null);

    const failed = live.find((r) => r.finished_at === null);
    if (failed) {
      throw new MigrationError(
        `Migration ${failed.migration_name} failed earlier and must be resolved by hand before the app can start.`,
        "En tidigare uppdatering av databasen misslyckades och måste åtgärdas för hand innan appen kan starta.",
      );
    }

    const local = localMigrations(migrationsDir);
    const localNames = new Set(local.map((m) => m.name));
    const unknown = live.filter((r) => !localNames.has(r.migration_name));
    if (unknown.length > 0) {
      // Opening a database from a newer app version could lose data.
      throw new MigrationError(
        `The database was created by a newer version of the app (migration ${unknown[0].migration_name}). Update the app.`,
        "Databasen har skapats av en nyare version av Elevdokumentation. Installera den senaste versionen av appen.",
      );
    }

    const applied = new Map(live.map((r) => [r.migration_name, r.checksum]));
    for (const m of local) {
      const checksum = applied.get(m.name);
      if (checksum !== undefined && checksum !== m.checksum) {
        log(`Warning: migration ${m.name} was modified after it was applied.`);
      }
    }

    const pending = local.filter((m) => !applied.has(m.name));
    for (const m of pending) {
      applyMigration(db, m);
      log(`Applied migration ${m.name}`);
    }
    return pending.map((m) => m.name);
  } finally {
    db.close();
  }
}

// SQLite's procedure for schema changes (sqlite.org/lang_altertable.html):
// foreign keys off *outside* the transaction (PRAGMA foreign_keys is a no-op
// inside one, so the migration's own PRAGMA lines change nothing), apply,
// check every foreign key, commit. Rebuilding a table then can't cascade-
// delete its children, and a failing migration leaves the database as it was.
function applyMigration(db: Database.Database, m: { name: string; sql: string; checksum: string }) {
  const id = crypto.randomUUID();
  db.pragma("foreign_keys = OFF");
  try {
    db.transaction(() => {
      db.prepare(
        "INSERT INTO _prisma_migrations (id, checksum, migration_name, started_at, applied_steps_count) VALUES (?, ?, ?, ?, 0)",
      ).run(id, m.checksum, m.name, Date.now());
      db.exec(m.sql);
      const violations = db.pragma("foreign_key_check") as unknown[];
      if (violations.length > 0) {
        throw new MigrationError(
          `Migration ${m.name} would break ${violations.length} links between records.`,
          "Uppdateringen av databasen skulle ha förstört kopplingar mellan uppgifter och avbröts.",
        );
      }
      db.prepare("UPDATE _prisma_migrations SET finished_at = ?, applied_steps_count = 1 WHERE id = ?").run(
        Date.now(),
        id,
      );
    })();
  } catch (err) {
    throw err instanceof MigrationError
      ? err
      : new MigrationError(
          `Migration ${m.name} failed: ${err instanceof Error ? err.message : String(err)}`,
          "Uppdateringen av databasen misslyckades och avbröts.",
        );
  } finally {
    db.pragma("foreign_keys = ON");
  }
}
