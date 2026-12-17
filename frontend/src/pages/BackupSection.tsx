import { useRef, useState, type ChangeEvent } from "react";
import { BACKUP_FORMAT, backupExportUrl, getBackupSummary, importBackup, type BackupCounts } from "../api/backup";
import { errorMessage } from "../api/http";

interface PendingImport {
  fileName: string;
  text: string;
  exportedAt: string;
  incoming: BackupCounts;
  current: BackupCounts;
}

function plural(n: number, one: string, many: string): string {
  return `${n} ${n === 1 ? one : many}`;
}

function describe(counts: BackupCounts): string {
  return [
    plural(counts.students, "elev", "elever"),
    plural(counts.courses, "kurs", "kurser"),
    plural(counts.assignments, "uppgift", "uppgifter"),
    plural(counts.teachingGroups, "grupp", "grupper"),
    `${counts.assignmentGrades + counts.nationalTestGrades} betyg`,
    plural(counts.courseNotes, "anteckning", "anteckningar"),
  ].join(", ");
}

// Counts the rows in a parsed backup file, the same way the server will.
function countFile(data: Record<string, unknown>): BackupCounts {
  const n = (key: string) => (Array.isArray(data[key]) ? (data[key] as unknown[]).length : 0);
  return {
    courses: n("courses"),
    groupCourses: n("groupCourses"),
    assignments: n("assignments"),
    students: n("students"),
    teachingGroups: n("teachingGroups"),
    teachingGroupMembers: n("teachingGroupMembers"),
    assignmentGrades: n("assignmentGrades"),
    nationalTestGrades: n("nationalTestGrades"),
    courseNotes: n("courseNotes"),
    appSettings: n("appSettings"),
  };
}

export default function BackupSection() {
  const fileInput = useRef<HTMLInputElement>(null);
  const [pending, setPending] = useState<PendingImport | null>(null);
  const [error, setError] = useState("");
  const [importing, setImporting] = useState(false);
  const [done, setDone] = useState<string | null>(null);

  async function handleFile(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setError("");
    setDone(null);
    setPending(null);
    try {
      const text = await file.text();
      let parsed: { format?: unknown; exportedAt?: unknown; data?: unknown };
      try {
        parsed = JSON.parse(text);
      } catch {
        throw new Error("Filen är ingen säkerhetskopia från Elevdokumentation");
      }
      if (parsed?.format !== BACKUP_FORMAT || !parsed.data || typeof parsed.data !== "object") {
        throw new Error("Filen är ingen säkerhetskopia från Elevdokumentation");
      }
      const { counts: current } = await getBackupSummary();
      setPending({
        fileName: file.name,
        text,
        exportedAt: typeof parsed.exportedAt === "string" ? parsed.exportedAt.slice(0, 10) : "okänt datum",
        incoming: countFile(parsed.data as Record<string, unknown>),
        current,
      });
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  async function confirmImport() {
    if (!pending) return;
    setImporting(true);
    setError("");
    try {
      const result = await importBackup(pending.text);
      setPending(null);
      setDone(
        `Klart! Importerade ${describe(result.counts)}.` +
          (result.snapshotSaved ? " Den tidigare datan sparades som en kopia på servern." : ""),
      );
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setImporting(false);
    }
  }

  return (
    <section className="settings-section">
      <h2>Flytta eller säkerhetskopiera data</h2>
      <p className="hint">
        Exportera all data — elever, klasser, grupper, kurser, uppgifter, betyg, anteckningar och inställningar — till
        en fil. Importera filen i en annan instans av appen för att flytta dit allt. Filen innehåller elevuppgifter:
        förvara den säkert och radera den när flytten är klar.
      </p>
      <div className="settings-list">
        <div className="settings-row settings-row-static">
          <span className="settings-text">
            <span className="settings-title">Exportera</span>
            <span className="hint">Laddar ner all data som en JSON-fil.</span>
          </span>
          <a className="btn" href={backupExportUrl} download>
            Ladda ner
          </a>
        </div>
        <div className="settings-row settings-row-static">
          <span className="settings-text">
            <span className="settings-title">Importera</span>
            <span className="hint">
              Ersätter <strong>all</strong> data i den här instansen med innehållet i en exporterad fil. Du får se vad
              filen innehåller och bekräfta innan något ändras.
            </span>
          </span>
          <button type="button" className="btn" onClick={() => fileInput.current?.click()} disabled={importing}>
            Välj fil…
          </button>
          <input
            ref={fileInput}
            type="file"
            accept="application/json,.json"
            className="visually-hidden"
            tabIndex={-1}
            onChange={handleFile}
          />
        </div>
      </div>

      {pending && (
        <div className="backup-confirm" role="alertdialog" aria-labelledby="backup-confirm-title">
          <p id="backup-confirm-title" className="settings-title">
            Ersätta all data med {pending.fileName}?
          </p>
          <p>
            Filen exporterades {pending.exportedAt} och innehåller {describe(pending.incoming)}.
          </p>
          <p>
            Det här <strong>raderar</strong> allt som finns här nu: {describe(pending.current)}. En kopia av den
            nuvarande datan sparas automatiskt på servern innan importen.
          </p>
          <div className="backup-confirm-actions">
            <button type="button" className="btn btn-primary" onClick={confirmImport} disabled={importing}>
              {importing ? "Importerar…" : "Ersätt all data"}
            </button>
            <button type="button" className="btn" onClick={() => setPending(null)} disabled={importing}>
              Avbryt
            </button>
          </div>
        </div>
      )}

      {error && (
        <p className="hint" style={{ color: "var(--color-danger)" }}>
          {error}
        </p>
      )}
      {done && (
        <p className="backup-done">
          {done}{" "}
          {/* A full reload so every page and setting picks up the new data. */}
          <a href="/">Gå till elevlistan</a>
        </p>
      )}
    </section>
  );
}
