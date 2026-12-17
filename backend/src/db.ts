import { PrismaBetterSqlite3 } from "@prisma/adapter-better-sqlite3";
import { PrismaClient } from "./generated/prisma/client.js";

// The one database connection, opened by startServer (src/server.ts) before
// any request is handled. `prisma` is a live binding: modules import it at
// load time and see the client once openDatabase has run.
export let prisma: PrismaClient;
let openFile: string | null = null;

export function openDatabase(databaseFile: string): void {
  if (openFile !== null) throw new Error(`Database already open: ${openFile}`);
  // Prisma 5's engine stored DateTime columns as Unix milliseconds; keep
  // that format so existing databases and backups read back unchanged.
  const adapter = new PrismaBetterSqlite3({ url: databaseFile }, { timestampFormat: "unixepoch-ms" });
  prisma = new PrismaClient({ adapter });
  openFile = databaseFile;
}

// Absolute path of the open database file.
export function databasePath(): string {
  if (openFile === null) throw new Error("Database not open");
  return openFile;
}

export async function closeDatabase(): Promise<void> {
  if (openFile === null) return;
  await prisma.$disconnect();
  openFile = null;
}
