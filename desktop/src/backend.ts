import path from "node:path";
import { pathToFileURL } from "node:url";

// The backend (../backend) is staged next to this file in app/backend
// (scripts/stage.mjs) and loaded at runtime. These are the parts of its API
// the desktop app uses; see backend/src/server.ts and backend/src/backup.ts.

export interface RunningServer {
  port: number;
  url: string;
  close(): Promise<void>;
}

interface ServerModule {
  startServer(options: {
    databaseFile: string;
    port: number;
    host: string;
    frontendDist: string | null;
    migrationsDir: string;
    appToken: string;
    log: (message: string) => void;
  }): Promise<RunningServer>;
}

interface BackupModule {
  exportBackup(): Promise<unknown>;
}

export interface Backend {
  startServer: ServerModule["startServer"];
  exportBackup: BackupModule["exportBackup"];
  frontendDist: string;
  migrationsDir: string;
}

export async function loadBackend(appDir: string): Promise<Backend> {
  const load = (file: string) => import(pathToFileURL(path.join(appDir, file)).href);
  const server = (await load("backend/dist/server.js")) as ServerModule;
  const backup = (await load("backend/dist/backup.js")) as BackupModule;
  return {
    startServer: server.startServer,
    exportBackup: backup.exportBackup,
    frontendDist: path.join(appDir, "frontend/dist"),
    migrationsDir: path.join(appDir, "backend/prisma/migrations"),
  };
}
