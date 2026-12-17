import path from "node:path";
import express, { type ErrorRequestHandler } from "express";
import { studentsRouter } from "./routes/students.js";
import { assignmentsRouter } from "./routes/assignments.js";
import { coursesRouter } from "./routes/courses.js";
import { groupCoursesRouter } from "./routes/groupCourses.js";
import { teachingGroupsRouter } from "./routes/teachingGroups.js";
import { settingsRouter } from "./routes/settings.js";
import { backupRouter } from "./routes/backup.js";
import { rejectCrossSiteWrites, requireAppToken, securityHeaders } from "./security.js";

export interface AppOptions {
  // Built frontend (frontend/dist) to serve, or null for the API only.
  frontendDist: string | null;
  // Desktop app: refuse requests without this per-launch secret.
  appToken?: string;
}

export function createApp({ frontendDist, appToken }: AppOptions) {
  const app = express();

  app.disable("x-powered-by");
  if (appToken) app.use(requireAppToken(appToken));
  app.use(securityHeaders);

  // No CORS middleware: the frontend always talks to this API same-origin —
  // in dev, Vite's dev server proxies /api to this backend server-side (the
  // browser only ever sees http://localhost:5173); in production, this same
  // server serves the built frontend below, so /api is same-origin there too.
  // A real cross-origin caller was never a supported use case.
  // A backup of all data is far bigger than any other request; registered
  // first so the default 100kb limit below doesn't reject it.
  app.use("/api/backup/import", express.json({ limit: "50mb" }));
  app.use(express.json());
  // Form bodies only for the print form, which POSTs a list of student ids to
  // open the PDF in a new tab. Accepting them everywhere would let a plain
  // cross-site HTML form reach every endpoint.
  app.use("/api/students/pdf/selected", express.urlencoded({ extended: false, limit: "100kb" }));
  app.use("/api", rejectCrossSiteWrites);

  app.get("/api/health", (_req, res) => {
    res.json({ status: "ok" });
  });

  app.use("/api/students", studentsRouter);
  app.use("/api/assignments", assignmentsRouter);
  app.use("/api/courses", coursesRouter);
  app.use("/api/group-courses", groupCoursesRouter);
  app.use("/api/teaching-groups", teachingGroupsRouter);
  app.use("/api/settings", settingsRouter);
  app.use("/api/backup", backupRouter);

  // Anything under /api that didn't match a route above is a 404, not a
  // frontend page — must come before the static/SPA-fallback handling below.
  app.use("/api", (_req, res) => {
    res.status(404).json({ error: "Not found" });
  });

  // Serve the built frontend in a real deployment (see startServer). In dev,
  // Vite's own dev server serves the frontend instead.
  if (frontendDist) {
    app.use(express.static(frontendDist));
    app.get("*", (_req, res) => {
      res.sendFile(path.join(frontendDist, "index.html"));
    });
  }

  // Must be registered last. Catches errors forwarded via asyncHandler from
  // every route above, so a bad request or an unexpected Prisma error returns
  // a generic 500 instead of crashing the process (Express 4 does not catch
  // rejected promises from async handlers on its own).
  const errorHandler: ErrorRequestHandler = (err, _req, res, _next) => {
    // Malformed or oversized request bodies are the client's fault, not ours.
    const type = (err as { type?: string }).type;
    if (type === "entity.parse.failed") {
      res.status(400).json({ error: "Ogiltig förfrågan" });
      return;
    }
    if (type === "entity.too.large") {
      res.status(413).json({ error: "Förfrågan är för stor" });
      return;
    }
    console.error(err);
    res.status(500).json({ error: "Internt serverfel" });
  };
  app.use(errorHandler);

  return app;
}
