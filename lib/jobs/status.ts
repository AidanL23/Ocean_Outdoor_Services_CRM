// Single source of truth for job statuses. Keep in sync with the jobs_status_check
// constraint in supabase/migrations/005_edit_delete.sql.

export const JOB_STATUSES = [
  { value: "estimate", label: "Estimate" },
  { value: "scheduled", label: "Scheduled" },
  { value: "in_progress", label: "In Progress" },
  { value: "completed", label: "Completed" },
  { value: "invoiced", label: "Invoiced" },
  { value: "archived", label: "Archived" },
] as const;

export type JobStatus = (typeof JOB_STATUSES)[number]["value"];

export const DEFAULT_JOB_STATUS: JobStatus = "estimate";

/** Hidden from the jobs list unless asked for; still shown on the client page. */
export const ARCHIVED_JOB_STATUS: JobStatus = "archived";

/** Where Unarchive puts a job back to. */
export const UNARCHIVED_JOB_STATUS: JobStatus = "completed";

/** Not counted as active work on the dashboard. */
export const CLOSED_JOB_STATUSES: readonly JobStatus[] = ["completed", "invoiced", "archived"];

export function isJobStatus(value: unknown): value is JobStatus {
  return JOB_STATUSES.some((s) => s.value === value);
}

export function parseJobStatus(value: FormDataEntryValue | null): JobStatus {
  if (!isJobStatus(value)) throw new Error("Invalid project status");
  return value;
}
