import { PrismaBetterSqlite3 } from "@prisma/adapter-better-sqlite3";
import { PrismaClient } from "./generated/prisma/client.js";
import { databaseFile } from "./databaseFile.js";

// Prisma 5's engine stored DateTime columns as Unix milliseconds; keep that
// format so existing databases and backups read back unchanged.
function createClient() {
  const adapter = new PrismaBetterSqlite3({ url: databaseFile() }, { timestampFormat: "unixepoch-ms" });
  return new PrismaClient({ adapter });
}

const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

export const prisma = globalForPrisma.prisma ?? createClient();

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.prisma = prisma;
}
