import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { getSettings, updateFeatures, type FeatureSettings } from "./api/settings";

// Used if the settings can't be loaded, so a failed request never hides parts
// of the app by mistake.
const ALL_ON: FeatureSettings = { grading: true, notes: true, groups: true, statistics: true };

interface SettingsContextValue {
  features: FeatureSettings;
  setFeature: (key: keyof FeatureSettings, on: boolean) => Promise<void>;
}

const SettingsContext = createContext<SettingsContextValue | null>(null);

export function SettingsProvider({ children }: { children: ReactNode }) {
  const [features, setFeatures] = useState<FeatureSettings>(ALL_ON);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    getSettings()
      .then((s) => setFeatures(s.features))
      .catch(() => {})
      .finally(() => setLoaded(true));
  }, []);

  // Flips the switch right away and reverts it if saving fails.
  const setFeature = useCallback(async (key: keyof FeatureSettings, on: boolean) => {
    setFeatures((prev) => ({ ...prev, [key]: on }));
    try {
      const saved = await updateFeatures({ [key]: on });
      setFeatures(saved.features);
    } catch (err) {
      setFeatures((prev) => ({ ...prev, [key]: !on }));
      throw err;
    }
  }, []);

  // Rendering nothing until loaded avoids a flash of switched-off features.
  if (!loaded) return null;
  return <SettingsContext.Provider value={{ features, setFeature }}>{children}</SettingsContext.Provider>;
}

export function useFeatures(): SettingsContextValue {
  const value = useContext(SettingsContext);
  if (!value) throw new Error("useFeatures must be used inside SettingsProvider");
  return value;
}
