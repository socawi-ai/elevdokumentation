import { useEffect, useMemo, useState, type KeyboardEvent } from "react";
import { useNavigate } from "react-router-dom";
import { importStudents, listStudents, type Student } from "../api/students";
import { errorMessage } from "../api/http";
import { parseStudentList } from "../studentImportParser";

type RowStatus = "ok" | "invalid" | "duplicate";
type EditableField = "firstName" | "lastName" | "group";

interface PreviewRow {
  index: number;
  firstName: string;
  lastName: string;
  group: string;
  source: string;
  status: RowStatus;
  message?: string;
}

function normalizeKey(firstName: string, lastName: string, group: string): string {
  return `${firstName.trim().toLowerCase()}|${lastName.trim().toLowerCase()}|${group.trim().toLowerCase()}`;
}

function withStatus(rows: Omit<PreviewRow, "status">[], existing: Student[]): PreviewRow[] {
  const existingKeys = new Set(existing.map((s) => normalizeKey(s.firstName, s.lastName, s.group)));
  const seen = new Set<string>();
  return rows.map((row) => {
    const missing = [!row.firstName.trim() && "förnamn", !row.lastName.trim() && "efternamn", !row.group.trim() && "klass"]
      .filter(Boolean)
      .join(", ");
    if (missing) return { ...row, status: "invalid", message: `Saknar ${missing}` };
    const key = normalizeKey(row.firstName, row.lastName, row.group);
    if (existingKeys.has(key) || seen.has(key)) return { ...row, status: "duplicate", message: "Finns redan" };
    seen.add(key);
    return { ...row, status: "ok" };
  });
}

export default function StudentImportPage() {
  const [text, setText] = useState("");
  const [importing, setImporting] = useState(false);
  const [error, setError] = useState("");
  const [existingStudents, setExistingStudents] = useState<Student[]>([]);
  // Corrections made in the preview. Reset whenever the pasted text changes,
  // since row numbers then no longer line up.
  const [swapped, setSwapped] = useState(false);
  const [fallbackKlass, setFallbackKlass] = useState("");
  const [edits, setEdits] = useState<Record<number, Partial<Record<EditableField, string>>>>({});
  const [removed, setRemoved] = useState<Set<number>>(new Set());
  const navigate = useNavigate();

  useEffect(() => {
    listStudents().then(setExistingStudents);
  }, []);

  const parsed = useMemo(() => parseStudentList(text), [text]);
  const anyWithoutKlass = parsed.rows.some((r) => !r.group);

  const rows = useMemo(() => {
    const base = parsed.rows
      .map((r, index) => {
        const names = swapped ? { firstName: r.lastName, lastName: r.firstName } : r;
        return {
          index,
          firstName: names.firstName,
          lastName: names.lastName,
          group: r.group || fallbackKlass.trim().toUpperCase(),
          source: r.source,
          ...edits[index],
        };
      })
      .filter((r) => !removed.has(r.index));
    return withStatus(base, existingStudents);
  }, [parsed, swapped, fallbackKlass, edits, removed, existingStudents]);

  const validRows = rows.filter((r) => r.status === "ok");
  const invalidCount = rows.filter((r) => r.status === "invalid").length;
  const duplicateCount = rows.filter((r) => r.status === "duplicate").length;

  function handleTextChange(next: string) {
    setText(next);
    setEdits({});
    setRemoved(new Set());
    setSwapped(false);
  }

  function editCell(index: number, field: EditableField, value: string) {
    setEdits((prev) => ({ ...prev, [index]: { ...prev[index], [field]: value } }));
  }

  function removeRow(index: number) {
    setRemoved((prev) => new Set(prev).add(index));
  }

  function handleTextareaKeyDown(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key !== "Tab") return;
    e.preventDefault();
    const el = e.currentTarget;
    const start = el.selectionStart;
    const end = el.selectionEnd;
    handleTextChange(text.slice(0, start) + "\t" + text.slice(end));
    requestAnimationFrame(() => {
      el.selectionStart = el.selectionEnd = start + 1;
    });
  }

  async function handleImport() {
    setImporting(true);
    setError("");
    try {
      await importStudents(
        validRows.map(({ firstName, lastName, group }) => ({
          firstName: firstName.trim(),
          lastName: lastName.trim(),
          group: group.trim(),
        })),
      );
      navigate("/");
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setImporting(false);
    }
  }

  return (
    <div>
      <h1>Importera elever</h1>
      <p className="hint">
        Klistra in elevlistan som den är — från ett kalkylark, ett skolsystem eller en webbsida. Namn, klass och
        kolumnernas ordning känns igen automatiskt, och sådant som personnummer, e-post och datum hoppas över.
        Kontrollera förhandsvisningen nedan och rätta direkt i tabellen om något blev fel. Elever som redan finns
        (samma namn och klass) hoppas över.
      </p>
      <textarea
        rows={10}
        style={{ width: "100%" }}
        value={text}
        onChange={(e) => handleTextChange(e.target.value)}
        onKeyDown={handleTextareaKeyDown}
        placeholder={"Klistra in här, t.ex.\n\nAndersson, Alice\tSA24\t080512-1234\nBerg, Bilal\tSA24\t080601-2345"}
      />

      {text.trim() !== "" && (
        <>
          <div className="import-options">
            <span className="hint">
              {parsed.rows.length} elever hittades
              {parsed.rows.length > 1 &&
                ` · tolkat som ${(parsed.nameOrder === "first-last") !== swapped ? "förnamn först" : "efternamn först"}`}
            </span>
            {parsed.rows.length > 0 && (
              <button type="button" className="btn btn-sm" onClick={() => setSwapped((s) => !s)}>
                ⇄ Byt plats på förnamn och efternamn
              </button>
            )}
            {anyWithoutKlass && (
              <label className="import-fallback">
                Klass för elever utan klass i listan
                <input
                  type="text"
                  value={fallbackKlass}
                  onChange={(e) => setFallbackKlass(e.target.value)}
                  placeholder="t.ex. SA24"
                />
              </label>
            )}
          </div>

          {parsed.ignored.length > 0 && (
            <details className="import-ignored">
              <summary className="hint">
                {parsed.ignored.length} {parsed.ignored.length === 1 ? "rad" : "rader"} hoppades över (rubriker,
                sidnummer o.d.)
              </summary>
              <ul>
                {parsed.ignored.map((line, i) => (
                  <li key={i}>
                    <code>{line}</code>
                  </li>
                ))}
              </ul>
            </details>
          )}
        </>
      )}

      {rows.length > 0 && (
        <>
          <p className="hint" style={{ marginTop: "1rem" }}>
            {validRows.length} redo att importera
            {invalidCount > 0 && <> — {invalidCount} behöver rättas</>}
            {duplicateCount > 0 && <> — {duplicateCount} dubbletter hoppas över</>}
          </p>
          <div className="table-wrap">
            <table className="import-table">
              <thead>
                <tr>
                  <th>Förnamn</th>
                  <th>Efternamn</th>
                  <th>Klass</th>
                  <th>Status</th>
                  <th>
                    <span className="visually-hidden">Ta bort</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr
                    key={row.index}
                    className={
                      row.status === "invalid" ? "row-invalid" : row.status === "duplicate" ? "row-duplicate" : undefined
                    }
                    title={`Från: ${row.source}`}
                  >
                    {(["firstName", "lastName", "group"] as const).map((field) => (
                      <td key={field}>
                        <input
                          type="text"
                          className="import-cell"
                          value={row[field]}
                          onChange={(e) => editCell(row.index, field, e.target.value)}
                          aria-label={`${field === "firstName" ? "Förnamn" : field === "lastName" ? "Efternamn" : "Klass"}, rad ${row.index + 1}`}
                        />
                      </td>
                    ))}
                    <td>
                      {row.status === "ok" && <span className="badge badge-ok">OK</span>}
                      {row.status === "invalid" && <span className="badge badge-error">{row.message}</span>}
                      {row.status === "duplicate" && <span className="badge badge-warning">{row.message}</span>}
                    </td>
                    <td>
                      <button
                        type="button"
                        className="btn btn-sm btn-ghost"
                        onClick={() => removeRow(row.index)}
                        aria-label={`Ta bort rad ${row.index + 1}`}
                        title="Ta bort raden från importen"
                      >
                        ✕
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}

      {error && (
        <p className="hint" style={{ marginTop: "1rem", color: "var(--color-danger)" }}>
          {error}
        </p>
      )}
      <p style={{ marginTop: "1.25rem" }}>
        <button className="btn btn-primary" onClick={handleImport} disabled={validRows.length === 0 || importing}>
          {importing ? "Importerar…" : `Importera ${validRows.length} elever`}
        </button>
      </p>
    </div>
  );
}
