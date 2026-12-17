import { handle } from "./http";

// See backend/src/backup.ts: a backup is all data as one JSON file, for
// moving it to another instance.
export const BACKUP_FORMAT = "elevdokumentation-backup";
export const backupExportUrl = "/api/backup/export";

export interface BackupCounts {
  courses: number;
  groupCourses: number;
  assignments: number;
  students: number;
  teachingGroups: number;
  teachingGroupMembers: number;
  assignmentGrades: number;
  nationalTestGrades: number;
  courseNotes: number;
  appSettings: number;
}

export function getBackupSummary(): Promise<{ counts: BackupCounts }> {
  return fetch("/api/backup/summary").then((res) => handle(res));
}

// Sends the file's text as-is rather than re-serialising the parsed object.
export function importBackup(fileText: string): Promise<{ counts: BackupCounts; snapshotSaved: boolean }> {
  return fetch("/api/backup/import", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: fileText,
  }).then((res) => handle(res));
}
