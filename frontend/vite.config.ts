import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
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
