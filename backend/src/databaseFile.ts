import path from "node:path";
import { fileURLToPath } from "node:url";

// The SQLite file named by DATABASE_URL ("file:/abs/path.db"), as an
// absolute path. A relative path is resolved against backend/prisma/, as
// Prisma 5 did, so existing setups keep pointing at the same file
// (prisma.config.ts resolves it the same way for migrations).
export function databaseFile(): string {
  const url = process.env.DATABASE_URL ?? "";
  if (!url.startsWith("file:")) {
    throw new Error('DATABASE_URL must be a SQLite file URL, e.g. "file:/app/data/studentracker.db"');
  }
  const file = url.slice("file:".length).split("?")[0];
  // ../prisma from both src/ and dist/.
  const prismaDir = path.join(path.dirname(fileURLToPath(import.meta.url)), "../prisma");
  return path.resolve(prismaDir, file);
}
