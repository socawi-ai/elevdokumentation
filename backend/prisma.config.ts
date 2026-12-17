import "dotenv/config";
import path from "node:path";
import { defineConfig } from "prisma/config";

// Used by the Prisma CLI (generate, migrate); the app itself connects in
// src/db.ts. DATABASE_URL comes from backend/.env in dev and from the
// Docker image's environment in production. A relative file path is
// resolved against prisma/, like src/databaseFile.ts does.
function databaseUrl(): string {
  const url = process.env.DATABASE_URL;
  if (!url?.startsWith("file:")) return url ?? "";
  return "file:" + path.resolve(import.meta.dirname, "prisma", url.slice("file:".length));
}

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: { path: "prisma/migrations" },
  datasource: { url: databaseUrl() },
});
