import type { AddressInfo } from "node:net";
import path from "node:path";
import fs from "node:fs";
import { fileURLToPath } from "node:url";
import { createApp } from "./app.js";
import { closeDatabase, openDatabase } from "./db.js";
import { runMigrations } from "./migrate.js";

// The whole backend as one call, for both the server (src/index.ts, from
// environment variables) and the desktop app (which picks its own data
// folder and port).

const backendDir = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");

export interface ServerOptions {
  // Absolute path of the SQLite file; created and migrated if needed.
  databaseFile: string;
  // 0 picks a free port.
  port: number;
  host: string;
  // Built frontend to serve; defaults to ../frontend/dist when it exists
  // (a real deployment), null serves the API only (dev: Vite serves it).
  frontendDist?: string | null;
  migrationsDir?: string;
  // Desktop app: per-launch secret the window sends as the app_token cookie.
  appToken?: string;
  log?: (message: string) => void;
}

export interface RunningServer {
  port: number;
  url: string;
  close(): Promise<void>;
}

function defaultFrontendDist(): string | null {
  const dist = path.join(backendDir, "../frontend/dist");
  return fs.existsSync(dist) ? dist : null;
}

export async function startServer(options: ServerOptions): Promise<RunningServer> {
  const log = options.log ?? console.log;
  runMigrations(options.databaseFile, options.migrationsDir ?? path.join(backendDir, "prisma/migrations"), log);
  openDatabase(options.databaseFile);

  const app = createApp({
    frontendDist: options.frontendDist === undefined ? defaultFrontendDist() : options.frontendDist,
    appToken: options.appToken,
  });
  const server = await new Promise<import("node:http").Server>((resolve, reject) => {
    const s = app.listen(options.port, options.host, () => resolve(s));
    s.once("error", reject);
  });
  const port = (server.address() as AddressInfo).port;
  const url = `http://${options.host.includes(":") ? `[${options.host}]` : options.host}:${port}`;
  log(`Backend listening on ${url}`);

  return {
    port,
    url,
    async close() {
      await new Promise<void>((resolve, reject) => server.close((err) => (err ? reject(err) : resolve())));
      await closeDatabase();
    },
  };
}
