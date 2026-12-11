export type MemberRole = "owner" | "admin" | "manager" | "supervisor" | "worker";
export type JobStatus =
  | "new" | "quoted" | "approved" | "scheduled" | "in_progress"
  | "on_hold" | "completed" | "invoiced" | "cancelled";

export interface BuildingSummary {
  id: string;
  building_ref: string;
  name: string;
  address: Record<string, unknown>;
  roof_type: string | null;
}

export interface JobSummary {
  id: string;
  job_number: string;
  title: string;
  status: JobStatus;
  building_id: string;
}
