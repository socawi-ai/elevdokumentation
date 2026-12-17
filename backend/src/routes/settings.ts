import { Router } from "express";
import { asyncHandler } from "../asyncHandler.js";
import { getFeatures, parseFeatures, saveFeatures } from "../settings.js";

export const settingsRouter = Router();

settingsRouter.get(
  "/",
  asyncHandler(async (_req, res) => {
    res.json({ features: await getFeatures() });
  }),
);

// Partial update: { features: { grading: false } } changes just that switch.
settingsRouter.put(
  "/",
  asyncHandler(async (req, res) => {
    const patch = parseFeatures(req.body?.features);
    if (Object.keys(patch).length === 0) {
      res.status(400).json({ error: "Inga giltiga inställningar" });
      return;
    }
    res.json({ features: await saveFeatures(patch) });
  }),
);
