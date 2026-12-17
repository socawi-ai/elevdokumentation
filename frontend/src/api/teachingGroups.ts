import { handle, sendJson } from "./http";

// A "grupp": the students taught one course together, possibly from several
// klasser.
export interface TeachingGroup {
  id: string;
  name: string;
  // null only for groups made before groups had a course.
  course: string | null;
  // Active students only.
  memberCount: number;
}

export function listTeachingGroups(): Promise<TeachingGroup[]> {
  return fetch("/api/teaching-groups").then((res) => handle(res));
}

export function createTeachingGroup(name: string, course: string): Promise<TeachingGroup> {
  return sendJson("/api/teaching-groups", "POST", { name, course });
}

export function updateTeachingGroup(
  id: string,
  data: { name?: string; course?: string },
): Promise<Pick<TeachingGroup, "id" | "name" | "course">> {
  return sendJson(`/api/teaching-groups/${id}`, "PUT", data);
}

// "SV3 SA24 (Svenska 3)" — for dropdowns, where the course disambiguates.
export function teachingGroupLabel(group: Pick<TeachingGroup, "name" | "course">): string {
  return group.course ? `${group.name} (${group.course})` : group.name;
}

export function deleteTeachingGroup(id: string): Promise<void> {
  return fetch(`/api/teaching-groups/${id}`, { method: "DELETE" }).then((res) => handle(res));
}

// The group's grade sheet for its course: students as rows and the course's
// assignments as columns.
export function teachingGroupPdfUrl(id: string): string {
  return `/api/teaching-groups/${id}/pdf`;
}

export function addGroupMembers(id: string, ids: string[]): Promise<{ added: number; alreadyMembers: number }> {
  return sendJson(`/api/teaching-groups/${id}/members`, "POST", { ids });
}

export function removeGroupMembers(id: string, ids: string[]): Promise<{ removed: number }> {
  return sendJson(`/api/teaching-groups/${id}/remove-members`, "POST", { ids });
}
