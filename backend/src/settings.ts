import { prisma } from "./db.js";

// Parts of the interface that can be switched off on the settings page to
// declutter it. Turning one off only hides it in the UI: stored data is kept
// (and still printed on the PDFs), and turning it back on shows it again.
export interface FeatureSettings {
  // The Betyg grid and the grade boxes/nationella prov on the student page.
  grading: boolean;
  // The per-course notes on the student page.
  notes: boolean;
  // Grupper: the page, the student list's group filter/column/actions.
  groups: boolean;
  statistics: boolean;
}

export const DEFAULT_FEATURES: FeatureSettings = {
  grading: true,
  notes: true,
  groups: true,
  statistics: true,
};

const FEATURES_KEY = "features";

export async function getFeatures(): Promise<FeatureSettings> {
  const row = await prisma.appSetting.findUnique({ where: { key: FEATURES_KEY } });
  if (!row) return { ...DEFAULT_FEATURES };
  try {
    return { ...DEFAULT_FEATURES, ...parseFeatures(JSON.parse(row.value)) };
  } catch {
    return { ...DEFAULT_FEATURES };
  }
}

// Keeps only known keys with boolean values, so a bad request (or a key from
// an older/newer version) can't end up in the stored settings.
export function parseFeatures(input: unknown): Partial<FeatureSettings> {
  if (typeof input !== "object" || input === null) return {};
  const result: Partial<FeatureSettings> = {};
  for (const key of Object.keys(DEFAULT_FEATURES) as (keyof FeatureSettings)[]) {
    const value = (input as Record<string, unknown>)[key];
    if (typeof value === "boolean") result[key] = value;
  }
  return result;
}

export async function saveFeatures(patch: Partial<FeatureSettings>): Promise<FeatureSettings> {
  const features = { ...(await getFeatures()), ...patch };
  const value = JSON.stringify(features);
  await prisma.appSetting.upsert({
    where: { key: FEATURES_KEY },
    create: { key: FEATURES_KEY, value },
    update: { value },
  });
  return features;
}
