import { useState } from "react";
import type { FeatureSettings } from "../api/settings";
import { errorMessage } from "../api/http";
import { useFeatures } from "../settingsContext";
import BackupSection from "./BackupSection";

const FEATURES: { key: keyof FeatureSettings; title: string; description: string }[] = [
  {
    key: "grading",
    title: "Betyg i appen",
    description:
      "Betygsvyn och betygsrutorna (uppgifter och nationella prov) på elevens sida. Stäng av om du sätter betyg för hand på utskrifterna.",
  },
  {
    key: "notes",
    title: "Anteckningar i appen",
    description: "Anteckningsfälten per kurs på elevens sida.",
  },
  {
    key: "groups",
    title: "Grupper",
    description: "Grupper-sidan, gruppfiltret och gruppkolumnen i elevlistan, och gruppöversikten (PDF).",
  },
  {
    key: "statistics",
    title: "Statistik",
    description: "Statistiksidan med betygsfördelning per kurs.",
  },
];

export default function SettingsPage() {
  const { features, setFeature } = useFeatures();
  const [error, setError] = useState("");
  const [busyKey, setBusyKey] = useState<keyof FeatureSettings | null>(null);

  async function toggle(key: keyof FeatureSettings, on: boolean) {
    setError("");
    setBusyKey(key);
    try {
      await setFeature(key, on);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusyKey(null);
    }
  }

  return (
    <div>
      <div className="page-header">
        <h1>Inställningar</h1>
      </div>
      <p className="hint" style={{ marginBottom: "1rem" }}>
        Stäng av det du inte använder för att göra appen enklare. Inget raderas: det som redan är ifyllt sparas och
        skrivs fortfarande ut på PDF:erna, och allt syns igen om du slår på funktionen.
      </p>
      {error && (
        <p className="hint" style={{ color: "var(--color-danger)" }}>
          {error}
        </p>
      )}
      <div className="settings-list">
        {FEATURES.map((f) => {
          const statisticsNeedsGrading = f.key === "statistics" && !features.grading;
          return (
            <label key={f.key} className="settings-row">
              <span className="settings-text">
                <span className="settings-title">{f.title}</span>
                <span className="hint">
                  {f.description}
                  {statisticsNeedsGrading && " Visas inte medan Betyg i appen är avstängt."}
                </span>
              </span>
              <input
                type="checkbox"
                role="switch"
                className="switch"
                checked={features[f.key]}
                disabled={busyKey !== null}
                onChange={(e) => toggle(f.key, e.target.checked)}
              />
            </label>
          );
        })}
      </div>
      <BackupSection />
    </div>
  );
}
