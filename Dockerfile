# Production image: builds the frontend (static files) and backend
# (compiled TypeScript), then ships a slim runtime that serves both from a
# single Express process. Not used for local dev — see .devcontainer/ for
# that; this is for `docker build .` / the GitHub Actions image publish.

FROM node:24-bookworm-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
COPY backend/package.json backend/package.json
COPY frontend/package.json frontend/package.json
# --ignore-scripts: nothing here needs an install script, and better-sqlite3
# (which ships prebuilt binaries) would otherwise be compiled from source by
# npm's implicit `node-gyp rebuild`, which needs Python and a compiler.
RUN npm ci --ignore-scripts
COPY backend backend
COPY frontend frontend
# Generates the Prisma client (with backend/tsconfig.json present) and
# compiles both workspaces.
RUN npm run build

FROM node:24-bookworm-slim AS prod-deps
WORKDIR /app
COPY package.json package-lock.json ./
COPY backend/package.json backend/package.json
COPY frontend/package.json frontend/package.json
# --omit=optional as well: the Prisma CLI is an optional peer of
# @prisma/client, so --omit=dev alone would still install it (and its
# tooling, ~270 MB) although nothing uses it at runtime.
RUN npm ci --omit=dev --omit=optional --ignore-scripts

# No Prisma CLI or OpenSSL needed at runtime: the app applies
# prisma/migrations itself on startup (backend/src/migrate.ts) and talks to
# SQLite through better-sqlite3.
FROM node:24-bookworm-slim AS runtime
WORKDIR /app
ENV NODE_ENV=production
ENV DATABASE_URL=file:/app/data/studentracker.db
COPY --from=prod-deps --chown=node:node /app/node_modules ./node_modules
COPY --from=build --chown=node:node /app/backend/dist ./backend/dist
COPY --from=build --chown=node:node /app/backend/prisma/migrations ./backend/prisma/migrations
COPY --chown=node:node backend/package.json ./backend/package.json
COPY --from=build --chown=node:node /app/frontend/dist ./frontend/dist
RUN mkdir -p /app/data && chown node:node /app/data
VOLUME /app/data
EXPOSE 3000
USER node
WORKDIR /app/backend
CMD ["node", "dist/index.js"]
