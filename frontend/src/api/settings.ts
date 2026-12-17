import { handle, sendJson } from "./http";

// See backend/src/settings.ts. Turning a feature off only hides it in the UI.
export interface FeatureSettings {
  grading: boolean;
  notes: boolean;
  groups: boolean;
  statistics: boolean;
}

export function getSettings(): Promise<{ features: FeatureSettings }> {
  return fetch("/api/settings").then((res) => handle(res));
}

export function updateFeatures(features: Partial<FeatureSettings>): Promise<{ features: FeatureSettings }> {
  return sendJson("/api/settings", "PUT", { features });
}
