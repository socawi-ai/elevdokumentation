import "dotenv/config";
import { databaseFile } from "./databaseFile.js";
import { startServer } from "./server.js";

// Server entry point (Docker, dev): configured by environment variables.
const port = Number(process.env.PORT ?? 3000);
// All interfaces in production (inside the container, where Docker's port
// mapping decides who can reach it); localhost otherwise, so a dev server
// with real student data isn't reachable from the network. HOST overrides.
const host = process.env.HOST ?? (process.env.NODE_ENV === "production" ? "0.0.0.0" : "127.0.0.1");

try {
  await startServer({ databaseFile: databaseFile(), port, host });
} catch (err) {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
}
