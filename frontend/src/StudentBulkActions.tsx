import { useState, type FormEvent } from "react";
import { bulkArchiveStudents, bulkUpdateGroup, type Student } from "./api/students";
import {
  addGroupMembers,
  createTeachingGroup,
  removeGroupMembers,
  teachingGroupLabel,
  type TeachingGroup,
} from "./api/teachingGroups";
import { errorMessage } from "./api/http";
import { useCourses } from "./coursesContext";

type Panel = "addGroup" | "removeGroup" | "klass";

// Select value for "create a new one" in the group/klass dropdowns.
const NEW = "__new__";

// The student list's toolbar while students are marked: one row of actions,
// and at most one small panel open below it for the action that needs a choice.
export default function StudentBulkActions({
  selectedIds,
  students,
  teachingGroups,
  klasser,
  groupsEnabled,
  onPrint,
  onClear,
  onChanged,
}: {
  selectedIds: Set<string>;
  students: Student[];
  teachingGroups: TeachingGroup[];
  klasser: string[];
  // False when Grupper is switched off in Inställningar.
  groupsEnabled: boolean;
  onPrint: () => void;
  onClear: () => void;
  // Called after a successful change, with a short summary to show the user.
  onChanged: (message: string) => void;
}) {
  const [panel, setPanel] = useState<Panel | null>(null);
  const [choice, setChoice] = useState("");
  const [newName, setNewName] = useState("");
  const [newCourse, setNewCourse] = useState("");
  const { courses } = useCourses();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const count = selectedIds.size;
  const selected = students.filter((s) => selectedIds.has(s.id));
  const removableGroups = teachingGroups.filter((g) => selected.some((s) => s.teachingGroupIds.includes(g.id)));
  const anyActive = selected.some((s) => !s.archived);
  const elever = count === 1 ? "1 elev" : `${count} elever`;

  function openPanel(next: Panel) {
    setError("");
    setNewName("");
    setNewCourse("");
    if (panel === next) {
      setPanel(null);
      return;
    }
    setPanel(next);
    // No preselected target (it's too easy to submit the wrong one), unless
    // there's only one to pick, or none and a new one has to be created.
    const options =
      next === "addGroup"
        ? teachingGroups.map((g) => g.id)
        : next === "removeGroup"
          ? removableGroups.map((g) => g.id)
          : klasser;
    if (options.length === 1) setChoice(options[0]);
    else if (options.length === 0 && next !== "removeGroup") setChoice(NEW);
    else setChoice("");
  }

  async function run(action: () => Promise<string>) {
    setBusy(true);
    setError("");
    try {
      const message = await action();
      setPanel(null);
      onChanged(message);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  const name = newName.trim();
  // Typing the name of a group that already exists just uses that group.
  const existingByName =
    panel === "addGroup" && choice === NEW
      ? teachingGroups.find((g) => g.name.toLowerCase() === name.toLowerCase())
      : undefined;
  const needsCourse = panel === "addGroup" && choice === NEW && !existingByName;
  const canSubmit = !busy && (choice === NEW ? name !== "" && (!needsCourse || newCourse !== "") : choice !== "");

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!canSubmit) return;
    const ids = [...selectedIds];

    if (panel === "addGroup") {
      run(async () => {
        const existing = choice === NEW ? existingByName : teachingGroups.find((g) => g.id === choice);
        const group = existing ?? (await createTeachingGroup(name, newCourse));
        const result = await addGroupMembers(group.id, ids);
        const parts = [`${result.added} tillagda i ${group.name}`];
        if (!existing) parts.unshift(`Gruppen ${group.name} skapades`);
        if (result.alreadyMembers > 0) parts.push(`${result.alreadyMembers} var redan med`);
        return parts.join(", ");
      });
    } else if (panel === "removeGroup") {
      const group = teachingGroups.find((g) => g.id === choice);
      if (!group) return;
      run(async () => {
        const result = await removeGroupMembers(group.id, ids);
        return `${result.removed} borttagna från ${group.name}`;
      });
    } else if (panel === "klass") {
      const klass = choice === NEW ? name : choice;
      run(async () => {
        const result = await bulkUpdateGroup(ids, klass);
        const parts = [`${result.updated} flyttade till ${klass}`];
        if (result.skipped > 0) parts.push(`${result.skipped} hoppades över (skulle bli dubbletter)`);
        if (result.notFound > 0) parts.push(`${result.notFound} hittades inte`);
        return parts.join(", ");
      });
    }
  }

  function handleArchive() {
    run(async () => {
      const result = await bulkArchiveStudents([...selectedIds]);
      return `${result.updated} arkiverade`;
    });
  }

  function panelButton(target: Panel, label: string, disabledReason?: string) {
    return (
      <button
        type="button"
        className={panel === target ? "btn btn-sm is-active" : "btn btn-sm"}
        onClick={() => openPanel(target)}
        disabled={busy || Boolean(disabledReason)}
        title={disabledReason}
        aria-expanded={panel === target}
      >
        {label}
      </button>
    );
  }

  return (
    <div className="list-toolbar has-selection">
      <div className="list-toolbar-info">
        <strong>{count} markerade</strong>
        <button type="button" className="btn btn-sm btn-ghost" onClick={onClear}>
          Avmarkera
        </button>
      </div>
      <div className="actions">
        {groupsEnabled && (
          <>
            {panelButton("addGroup", "Lägg i grupp")}
            {panelButton(
              "removeGroup",
              "Ta ur grupp",
              removableGroups.length === 0 ? "Ingen av de markerade eleverna är med i någon grupp" : undefined,
            )}
          </>
        )}
        {panelButton("klass", "Byt klass")}
        <button type="button" className="btn btn-sm" onClick={onPrint} disabled={busy}>
          Skriv ut (PDF)
        </button>
        {anyActive && (
          <button type="button" className="btn btn-sm" onClick={handleArchive} disabled={busy}>
            Arkivera
          </button>
        )}
      </div>

      {panel && (
        <form className="bulk-panel" onSubmit={handleSubmit}>
          <label htmlFor="bulk-choice">
            {panel === "klass"
              ? `Flytta ${elever} till`
              : panel === "addGroup"
                ? `Lägg ${elever} i`
                : `Ta ${elever} ur`}
          </label>
          <select id="bulk-choice" value={choice} onChange={(e) => setChoice(e.target.value)}>
            <option value="" disabled>
              {panel === "klass" ? "Välj klass…" : "Välj grupp…"}
            </option>
            {panel === "klass"
              ? klasser.map((k) => (
                  <option key={k} value={k}>
                    {k}
                  </option>
                ))
              : (panel === "addGroup" ? teachingGroups : removableGroups).map((g) => (
                  <option key={g.id} value={g.id}>
                    {teachingGroupLabel(g)}
                  </option>
                ))}
            {panel !== "removeGroup" && (
              <option value={NEW}>{panel === "klass" ? "+ Ny klass…" : "+ Ny grupp…"}</option>
            )}
          </select>
          {choice === NEW && (
            <input
              autoFocus
              type="text"
              placeholder={panel === "klass" ? "Namn på ny klass" : "Namn på ny grupp"}
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
            />
          )}
          {needsCourse && (
            <select value={newCourse} onChange={(e) => setNewCourse(e.target.value)} aria-label="Kurs för nya gruppen">
              <option value="" disabled>
                Välj kurs…
              </option>
              {courses.map((c) => (
                <option key={c.name} value={c.name}>
                  {c.name}
                </option>
              ))}
            </select>
          )}
          <button type="submit" className="btn btn-sm btn-primary" disabled={!canSubmit}>
            {panel === "klass" ? "Flytta" : panel === "addGroup" ? "Lägg till" : "Ta bort"}
          </button>
          <button type="button" className="btn btn-sm btn-ghost" onClick={() => setPanel(null)}>
            Avbryt
          </button>
        </form>
      )}
      {error && <p className="bulk-error">{error}</p>}
    </div>
  );
}
