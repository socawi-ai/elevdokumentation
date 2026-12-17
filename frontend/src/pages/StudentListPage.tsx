import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import {
  listStudents,
  deleteStudent,
  archiveStudent,
  unarchiveStudent,
  openStudentsPdf,
  type Student,
  type StatusFilter,
} from "../api/students";
import { errorMessage } from "../api/http";
import {
  listTeachingGroups,
  teachingGroupLabel,
  teachingGroupPdfUrl,
  type TeachingGroup,
} from "../api/teachingGroups";
import {
  applyFilters,
  DEFAULT_FILTERS,
  extractYear,
  filtersQuery,
  filtersToParams,
  readFilters,
  type SortField,
  type StudentFilters,
} from "../studentFilters";
import StudentBulkActions from "../StudentBulkActions";
import { useFeatures } from "../settingsContext";

export default function StudentListPage() {
  const [students, setStudents] = useState<Student[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchParams, setSearchParams] = useSearchParams();
  const { features } = useFeatures();
  // With Grupper switched off, a grupp left in the URL (e.g. a bookmark) is ignored.
  const filters = useMemo(() => {
    const f = readFilters(searchParams);
    return features.groups ? f : { ...f, grupp: "" };
  }, [searchParams, features.groups]);
  const {
    q: search,
    klass: groupFilter,
    grupp: teachingGroupFilter,
    year: yearFilter,
    status: statusFilter,
    sort: sortField,
    dir: sortDirection,
  } = filters;
  const [teachingGroups, setTeachingGroups] = useState<TeachingGroup[]>([]);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [rowError, setRowError] = useState("");
  const [notice, setNotice] = useState("");
  const noticeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Only the first load shows "Laddar…"; later refreshes (after an edit)
  // update the list in place so the page doesn't flash or lose its scroll.
  function refresh() {
    Promise.all([listStudents(statusFilter), listTeachingGroups()])
      .then(([data, groupList]) => {
        setStudents(data);
        setTeachingGroups(groupList);
        const validIds = new Set(data.map((s) => s.id));
        setSelectedIds((prev) => new Set([...prev].filter((id) => validIds.has(id))));
      })
      .catch((err) => setRowError(errorMessage(err)))
      .finally(() => setLoading(false));
  }

  useEffect(refresh, [statusFilter]);

  useEffect(
    () => () => {
      if (noticeTimerRef.current) clearTimeout(noticeTimerRef.current);
    },
    [],
  );

  function showNotice(message: string) {
    setNotice(message);
    if (noticeTimerRef.current) clearTimeout(noticeTimerRef.current);
    noticeTimerRef.current = setTimeout(() => setNotice(""), 6000);
  }

  const groups = useMemo(() => {
    const collator = new Intl.Collator("sv");
    return [...new Set(students.map((s) => s.group))].sort(collator.compare);
  }, [students]);

  const years = useMemo(() => {
    const collator = new Intl.Collator("sv");
    return [...new Set(students.map((s) => extractYear(s.group)).filter((y): y is string => y !== null))].sort(
      collator.compare,
    );
  }, [students]);

  const teachingGroupNames = useMemo(() => new Map(teachingGroups.map((g) => [g.id, g.name])), [teachingGroups]);

  const sortedStudents = useMemo(() => applyFilters(students, filters), [students, filters]);

  // Status isn't counted: it picks which list is shown, and "Skriv ut alla"
  // should still read naturally for e.g. the full archived list.
  const narrowingFilters =
    search.trim() !== "" || groupFilter !== "" || teachingGroupFilter !== "" || yearFilter !== "";
  const filtersActive = narrowingFilters || statusFilter !== "active";

  // replace: typing in the search box shouldn't push one history entry per key.
  function updateFilters(patch: Partial<StudentFilters>) {
    setSearchParams(filtersToParams({ ...filters, ...patch }), { replace: true });
  }

  function clearFilters() {
    updateFilters({ q: "", klass: "", grupp: "", year: "", status: DEFAULT_FILTERS.status });
  }

  function handleSort(field: SortField) {
    if (field === sortField) {
      updateFilters({ dir: sortDirection === "asc" ? "desc" : "asc" });
    } else {
      updateFilters({ sort: field, dir: "asc" });
    }
  }

  function printSelected() {
    // Print in the list's current sort order, not click order. Selected
    // students hidden by the current filter still print, after the visible ones.
    const visible = sortedStudents.filter((s) => selectedIds.has(s.id)).map((s) => s.id);
    const hidden = [...selectedIds].filter((id) => !visible.includes(id));
    openStudentsPdf([...visible, ...hidden]);
  }

  function sortArrow(field: SortField) {
    if (field !== sortField) return null;
    return <span className="sort-arrow">{sortDirection === "asc" ? "▲" : "▼"}</span>;
  }

  async function handleDelete(student: Student) {
    const ok = window.confirm(
      `Ta bort ${student.firstName} ${student.lastName} permanent?\n\n` +
        "Alla betyg och anteckningar för eleven raderas och kan inte återställas. " +
        "Vill du bara dölja eleven (t.ex. när hen slutat), använd Arkivera istället.",
    );
    if (!ok) return;
    setRowError("");
    try {
      await deleteStudent(student.id);
      refresh();
    } catch (err) {
      setRowError(errorMessage(err));
    }
  }

  async function handleArchive(id: string) {
    setRowError("");
    try {
      await archiveStudent(id);
      refresh();
    } catch (err) {
      setRowError(errorMessage(err));
    }
  }

  async function handleUnarchive(id: string) {
    setRowError("");
    try {
      await unarchiveStudent(id);
      refresh();
    } catch (err) {
      setRowError(errorMessage(err));
    }
  }

  function toggleSelected(id: string) {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  const allVisibleSelected = sortedStudents.length > 0 && sortedStudents.every((s) => selectedIds.has(s.id));

  function toggleSelectAll() {
    if (allVisibleSelected) {
      setSelectedIds((prev) => {
        const next = new Set(prev);
        sortedStudents.forEach((s) => next.delete(s.id));
        return next;
      });
    } else {
      setSelectedIds((prev) => new Set([...prev, ...sortedStudents.map((s) => s.id)]));
    }
  }

  if (loading) return <p className="loading-state">Laddar…</p>;

  const showGroupsColumn = features.groups && teachingGroups.length > 0;

  return (
    <div>
      <div className="page-header">
        <h1>Elever</h1>
        <div className="actions">
          <Link className="btn btn-primary" to="/students/new">
            + Ny elev
          </Link>
          <Link className="btn" to="/students/import">
            Importera elever
          </Link>
        </div>
      </div>

      <div className="list-filters">
        <input
          type="text"
          placeholder="Sök namn…"
          value={search}
          onChange={(e) => updateFilters({ q: e.target.value })}
        />
        <select value={groupFilter} onChange={(e) => updateFilters({ klass: e.target.value })} aria-label="Klass">
          <option value="">Alla klasser</option>
          {groups.map((g) => (
            <option key={g} value={g}>
              {g}
            </option>
          ))}
        </select>
        {showGroupsColumn && (
          <select
            value={teachingGroupFilter}
            onChange={(e) => updateFilters({ grupp: e.target.value })}
            aria-label="Grupp"
          >
            <option value="">Alla grupper</option>
            {teachingGroups.map((g) => (
              <option key={g.id} value={g.id}>
                {teachingGroupLabel(g)}
              </option>
            ))}
          </select>
        )}
        <select value={yearFilter} onChange={(e) => updateFilters({ year: e.target.value })} aria-label="Årskull">
          <option value="">Alla årskullar</option>
          {years.map((y) => (
            <option key={y} value={y}>
              {y}
            </option>
          ))}
        </select>
        <select
          value={statusFilter}
          onChange={(e) => updateFilters({ status: e.target.value as StatusFilter })}
          aria-label="Status"
        >
          <option value="active">Aktiva</option>
          <option value="archived">Arkiverade</option>
          <option value="all">Alla</option>
        </select>
        {filtersActive && (
          <button type="button" className="btn btn-sm btn-ghost" onClick={clearFilters}>
            Rensa filter
          </button>
        )}
      </div>

      {selectedIds.size > 0 ? (
        <StudentBulkActions
          selectedIds={selectedIds}
          students={students}
          teachingGroups={teachingGroups}
          klasser={groups}
          groupsEnabled={features.groups}
          onPrint={printSelected}
          onClear={() => setSelectedIds(new Set())}
          onChanged={(message) => {
            showNotice(message);
            refresh();
          }}
        />
      ) : (
        <div className="list-toolbar">
          <span className="list-toolbar-info hint">
            {sortedStudents.length === students.length
              ? `${students.length} elever`
              : `${sortedStudents.length} av ${students.length} elever`}
            {sortedStudents.length > 0 && " · markera elever för fler val"}
          </span>
          <div className="actions">
            {teachingGroupNames.has(teachingGroupFilter) && (
              <a
                className="btn btn-sm"
                href={teachingGroupPdfUrl(teachingGroupFilter)}
                target="_blank"
                rel="noreferrer"
                title="Alla elever i gruppen med kursens uppgifter"
              >
                Gruppöversikt (PDF)
              </a>
            )}
            {sortedStudents.length > 0 && (
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => openStudentsPdf(sortedStudents.map((s) => s.id))}
              >
                {narrowingFilters ? "Skriv ut filtrerade" : "Skriv ut alla"} ({sortedStudents.length})
              </button>
            )}
          </div>
        </div>
      )}
      {notice && (
        <p className="hint" role="status">
          {notice}
        </p>
      )}
      {rowError && (
        <p className="hint" style={{ color: "var(--color-danger)" }}>
          {rowError}
        </p>
      )}

      {students.length === 0 ? (
        <p className="empty-state">{statusFilter === "archived" ? "Inga arkiverade elever." : "Inga elever ännu."}</p>
      ) : sortedStudents.length === 0 ? (
        <p className="empty-state">Inga elever matchar filtret.</p>
      ) : (
        <div className="table-wrap table-wrap-scroll student-table-wrap">
          <table className="student-table">
            <thead>
              <tr>
                <th className="col-check">
                  <input
                    type="checkbox"
                    checked={allVisibleSelected}
                    onChange={toggleSelectAll}
                    aria-label="Markera alla"
                  />
                </th>
                <th className="sortable-header" onClick={() => handleSort("firstName")}>
                  Förnamn {sortArrow("firstName")}
                </th>
                <th className="sortable-header" onClick={() => handleSort("lastName")}>
                  Efternamn {sortArrow("lastName")}
                </th>
                <th className="sortable-header" onClick={() => handleSort("group")}>
                  Klass {sortArrow("group")}
                </th>
                {showGroupsColumn && <th>Grupper</th>}
                <th className="col-actions">
                  <span className="visually-hidden">Åtgärder</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {sortedStudents.map((s) => {
                const editUrl = `/students/${s.id}/edit${filtersQuery(filters)}`;
                return (
                  <tr key={s.id} className={selectedIds.has(s.id) ? "row-selected" : undefined}>
                    <td className="col-check">
                      <input
                        type="checkbox"
                        checked={selectedIds.has(s.id)}
                        onChange={() => toggleSelected(s.id)}
                        aria-label={`Markera ${s.firstName} ${s.lastName}`}
                      />
                    </td>
                    <td>
                      <Link className="student-link" to={editUrl}>
                        {s.firstName}
                      </Link>
                      {s.archived && (
                        <span className="badge badge-warning" style={{ marginLeft: "0.4rem" }}>
                          Arkiverad
                        </span>
                      )}
                    </td>
                    <td>
                      <Link className="student-link" to={editUrl}>
                        {s.lastName}
                      </Link>
                    </td>
                    <td>{s.group}</td>
                    {showGroupsColumn && (
                      <td>
                        <span className="badge-list">
                          {s.teachingGroupIds
                            .map((id) => teachingGroupNames.get(id))
                            .filter((name): name is string => Boolean(name))
                            .sort(new Intl.Collator("sv").compare)
                            .map((name) => (
                              <span key={name} className="badge badge-ok">
                                {name}
                              </span>
                            ))}
                        </span>
                      </td>
                    )}
                    <td className="col-actions">
                      <div className="row-actions">
                        <a
                          className="btn btn-sm btn-ghost"
                          href={`/api/students/${s.id}/pdf`}
                          target="_blank"
                          rel="noreferrer"
                        >
                          PDF
                        </a>
                        {s.archived ? (
                          <button className="btn btn-sm btn-ghost" onClick={() => handleUnarchive(s.id)}>
                            Återaktivera
                          </button>
                        ) : (
                          <button className="btn btn-sm btn-ghost" onClick={() => handleArchive(s.id)}>
                            Arkivera
                          </button>
                        )}
                        <button
                          className="btn btn-sm btn-danger"
                          onClick={() => handleDelete(s)}
                          aria-label={`Ta bort ${s.firstName} ${s.lastName}`}
                          title="Ta bort permanent"
                        >
                          Ta bort
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
