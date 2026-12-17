import { useEffect, useMemo, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import {
  createTeachingGroup,
  deleteTeachingGroup,
  listTeachingGroups,
  teachingGroupPdfUrl,
  updateTeachingGroup,
  type TeachingGroup,
} from "../api/teachingGroups";
import { listStudents, type Student } from "../api/students";
import { errorMessage } from "../api/http";
import { DEFAULT_FILTERS, filtersQuery } from "../studentFilters";
import RenameableText from "../RenameableText";
import { useCourses } from "../coursesContext";
import { useFeatures } from "../settingsContext";

export default function GroupsPage() {
  const [groups, setGroups] = useState<TeachingGroup[]>([]);
  const [students, setStudents] = useState<Student[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [newName, setNewName] = useState("");
  const [newCourse, setNewCourse] = useState("");
  const { courses } = useCourses();
  const { features } = useFeatures();

  async function refresh() {
    const [g, s] = await Promise.all([listTeachingGroups(), listStudents("active")]);
    setGroups(g);
    setStudents(s);
  }

  useEffect(() => {
    refresh()
      .catch((err) => setError(errorMessage(err)))
      .finally(() => setLoading(false));
  }, []);

  // Which klasser each group's active students come from.
  const klasserByGroup = useMemo(() => {
    const map = new Map<string, Set<string>>();
    for (const s of students) {
      for (const id of s.teachingGroupIds) {
        if (!map.has(id)) map.set(id, new Set());
        map.get(id)!.add(s.group);
      }
    }
    const collator = new Intl.Collator("sv");
    return new Map([...map].map(([id, set]) => [id, [...set].sort(collator.compare)]));
  }, [students]);

  // Wraps every mutation: show its error instead of failing silently, and
  // always re-sync with the server afterwards.
  async function run(action: () => Promise<unknown>) {
    setError("");
    try {
      await action();
    } catch (err) {
      setError(errorMessage(err));
    }
    await refresh().catch((err) => setError(errorMessage(err)));
  }

  function handleCreate(e: FormEvent) {
    e.preventDefault();
    const name = newName.trim();
    if (!name || !newCourse) return;
    run(async () => {
      await createTeachingGroup(name, newCourse);
      setNewName("");
    });
  }

  function handleDelete(group: TeachingGroup) {
    const ok = window.confirm(
      `Ta bort gruppen "${group.name}"?\n\n` +
        "Bara grupperingen tas bort — eleverna, deras klasser och betyg påverkas inte.",
    );
    if (!ok) return;
    run(() => deleteTeachingGroup(group.id));
  }

  if (loading) return <p className="loading-state">Laddar…</p>;

  return (
    <div>
      <div className="page-header">
        <h1>Grupper</h1>
      </div>
      <p className="hint" style={{ marginBottom: "1rem" }}>
        En grupp är eleverna som läser en kurs tillsammans, t.ex. "SV3 SA24" för Svenska 3. Gruppen kan blanda elever
        från flera klasser, och en elev kan vara med i flera grupper. Lägg till elever genom att markera dem i{" "}
        <Link to="/">elevlistan</Link> eller på elevens sida.
      </p>
      {error && (
        <p className="hint" style={{ color: "var(--color-danger)" }}>
          {error}
        </p>
      )}

      <form className="inline-form" style={{ marginBottom: "1rem" }} onSubmit={handleCreate}>
        <input placeholder="Namn på ny grupp, t.ex. SV3 SA24" value={newName} onChange={(e) => setNewName(e.target.value)} />
        <select value={newCourse} onChange={(e) => setNewCourse(e.target.value)} aria-label="Kurs" required>
          <option value="" disabled>
            Välj kurs…
          </option>
          {courses.map((c) => (
            <option key={c.name} value={c.name}>
              {c.name}
            </option>
          ))}
        </select>
        <button className="btn btn-primary btn-sm" type="submit" disabled={!newName.trim() || !newCourse}>
          + Skapa grupp
        </button>
      </form>

      {groups.length === 0 ? (
        <p className="empty-state">Inga grupper ännu.</p>
      ) : (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Grupp</th>
                <th>Kurs</th>
                <th>Elever</th>
                <th>Klasser</th>
                <th>Åtgärder</th>
              </tr>
            </thead>
            <tbody>
              {groups.map((g) => (
                <tr key={g.id}>
                  <td>
                    <RenameableText value={g.name} onSave={(name) => run(() => updateTeachingGroup(g.id, { name }))} />
                  </td>
                  <td>
                    <select
                      className={g.course ? "inline-select" : "inline-select needs-choice"}
                      value={g.course ?? ""}
                      onChange={(e) => run(() => updateTeachingGroup(g.id, { course: e.target.value }))}
                      aria-label={`Kurs för ${g.name}`}
                    >
                      {!g.course && (
                        <option value="" disabled>
                          Välj kurs…
                        </option>
                      )}
                      {courses.map((c) => (
                        <option key={c.name} value={c.name}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td>{g.memberCount}</td>
                  <td className="hint">{(klasserByGroup.get(g.id) ?? []).join(", ") || "–"}</td>
                  <td>
                    <div className="actions">
                      <Link className="btn btn-sm" to={`/${filtersQuery({ ...DEFAULT_FILTERS, grupp: g.id })}`}>
                        Visa elever
                      </Link>
                      {features.grading && (
                        <Link
                          className="btn btn-sm"
                          to={`/betyg?${new URLSearchParams({ grupp: g.id, ...(g.course ? { course: g.course } : {}) })}`}
                        >
                          Betyg
                        </Link>
                      )}
                      <a
                        className="btn btn-sm"
                        href={teachingGroupPdfUrl(g.id)}
                        target="_blank"
                        rel="noreferrer"
                        title="Alla elever i gruppen med kursens uppgifter"
                      >
                        Gruppöversikt (PDF)
                      </a>
                      <button className="btn btn-sm btn-danger" onClick={() => handleDelete(g)}>
                        Ta bort
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
