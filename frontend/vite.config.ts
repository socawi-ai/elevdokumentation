import { readFileSync } from "node:fs";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// The app's version lives in the root package.json (shared with the desktop
// app and checked against release tags).
const { version } = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8"));

export default defineConfig({
  plugins: [react()],
  define: {
    __APP_VERSION__: JSON.stringify(version),
  },
  server: {
    // localhost only: the dev server serves source files and must never be
    // reachable from the network. The devcontainer sets VITE_DEV_HOST so its
    // localhost-only port mapping can reach it.
    host: process.env.VITE_DEV_HOST ?? "localhost",
    port: 5173,
    proxy: {
      "/api": "http://localhost:3000",
    },
  },
});
