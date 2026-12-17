// Assembles desktop/app: the folder Electron runs and electron-builder
// packages. It holds the compiled main process (dist/), the built backend and
// frontend, and the backend's production dependencies at the exact versions
// in the repo's package-lock.json. Nothing is compiled: better-sqlite3 13
// ships prebuilt N-API binaries that work in Node and Electron alike.
// usage: node scripts/stage.mjs   (run by `npm run build`)
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const desktop = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const root = path.resolve(desktop, "..");
const appDir = path.join(desktop, "app");
const depsDir = path.join(desktop, ".stage-deps");
const run = (cmd, args, cwd) => execFileSync(cmd, args, { cwd, stdio: "inherit", shell: process.platform === "win32" });
const copy = (from, to) => fs.cpSync(path.join(root, from), path.join(appDir, to ?? from), { recursive: true });
const readJson = (file) => JSON.parse(fs.readFileSync(file, "utf8"));

console.log("› Building frontend and backend");
run("npm", ["run", "build"], root);

console.log("› Installing the backend's production dependencies");
// A copy of the workspace manifests and lockfile, so `npm ci` installs the
// same versions the server image uses. No install scripts are needed.
fs.rmSync(depsDir, { recursive: true, force: true });
for (const file of ["package.json", "package-lock.json", "backend/package.json", "frontend/package.json"]) {
  fs.mkdirSync(path.dirname(path.join(depsDir, file)), { recursive: true });
  fs.copyFileSync(path.join(root, file), path.join(depsDir, file));
}
run("npm", ["ci", "--omit=dev", "--omit=optional", "--workspace", "backend", "--ignore-scripts", "--no-audit", "--no-fund"], depsDir);

console.log("› Assembling app/");
fs.rmSync(appDir, { recursive: true, force: true });
fs.mkdirSync(appDir);
fs.renameSync(path.join(depsDir, "node_modules"), path.join(appDir, "node_modules"));
fs.rmSync(depsDir, { recursive: true, force: true });
// npm's workspace links (symlinks, or junctions on Windows) pointed into
// .stage-deps, which is gone; the app doesn't need them.
for (const link of ["backend", "frontend"]) fs.rmSync(path.join(appDir, "node_modules", link), { recursive: true, force: true });

copy("backend/dist");
copy("backend/prisma/migrations");
copy("backend/package.json"); // "type": "module" for backend/dist
copy("frontend/dist");
copy("assets/icon.png", "icon.png");
fs.cpSync(path.join(desktop, "dist"), appDir, { recursive: true });

const backendPkg = readJson(path.join(root, "backend/package.json"));
const lock = readJson(path.join(root, "package-lock.json")).packages;
const rootPkg = readJson(path.join(root, "package.json"));
const manifest = {
  name: "elevdokumentation",
  productName: "Elevdokumentation",
  version: rootPkg.version, // the one version, see the root package.json
  description: "Dokumentation av elevers uppgifter, betyg och anteckningar",
  author: "Elevdokumentation contributors",
  license: "AGPL-3.0-only",
  homepage: "https://github.com/socawi-ai/elevdokumentation",
  type: "module",
  main: "main.js",
  // Exact installed versions, so electron-builder packages what was tested.
  dependencies: Object.fromEntries(
    Object.keys(backendPkg.dependencies).map((name) => [name, lock[`node_modules/${name}`].version]),
  ),
};
fs.writeFileSync(path.join(appDir, "package.json"), JSON.stringify(manifest, null, 2) + "\n");

const electronVersion = readJson(path.join(desktop, "node_modules/electron/package.json")).version;
console.log(`✓ app/ ready (Electron ${electronVersion}, version ${manifest.version})`);
