import { Router } from "express";
import { asyncHandler } from "../asyncHandler.js";
import { BackupError, currentCounts, exportBackup, importBackup, parseBackup } from "../backup.js";

export const backupRouter = Router();

backupRouter.get(
  "/export",
  asyncHandler(async (_req, res) => {
    const backup = await exportBackup();
    const date = backup.exportedAt.slice(0, 10);
    res.setHeader("Content-Disposition", `attachment; filename="elevdokumentation-${date}.json"`);
    res.setHeader("Cache-Control", "no-store");
    res.type("application/json").send(JSON.stringify(backup, null, 2));
  }),
);

// What an import would replace, shown before the teacher confirms.
backupRouter.get(
  "/summary",
  asyncHandler(async (_req, res) => {
    res.json({ counts: await currentCounts() });
  }),
);

// Replaces ALL data with the uploaded backup.
backupRouter.post(
  "/import",
  asyncHandler(async (req, res) => {
    let data;
    try {
      data = parseBackup(req.body);
    } catch (err) {
      if (err instanceof BackupError) {
        res.status(400).json({ error: err.message });
        return;
      }
      throw err;
    }
    try {
      const { counts, snapshot } = await importBackup(data);
      res.json({ counts, snapshotSaved: snapshot !== null });
    } catch (err) {
      if (err instanceof BackupError) {
        res.status(400).json({ error: err.message });
        return;
      }
      throw err;
    }
  }),
);
