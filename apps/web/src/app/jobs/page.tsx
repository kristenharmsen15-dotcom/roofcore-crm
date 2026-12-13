
"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import Link from "next/link";
import { createClient } from "../../lib/supabase";
import Sidebar from "../../components/Sidebar";

type Membership = {
  company_id: string;
  user_id: string;
  role: string;
  profiles: { full_name: string | null } | null;
  companies: { name: string; slug: string } | null;
};

type Building = {
  id: string;
  building_ref: string;
  name: string;
  currency: string;
};

type Job = {
  id: string;
  company_id: string;
  building_id: string;
  job_number: string;
  title: string;
  description: string | null;
  status: string;
  scheduled_start: string | null;
  scheduled_end: string | null;
  budget_amount: number | null;
  currency: string;
  created_at: string;
  updated_at: string;
};

type JobAssignment = {
  id: string;
  job_id: string;
  user_id: string;
  assigned_at: string;
};

type JobTeamMember = {
  user_id: string;
  full_name: string;
  role: string;
};

const statuses = [
  "new",
  "quoted",
  "approved",
  "scheduled",
  "in_progress",
  "on_hold",
  "completed",
  "invoiced",
  "cancelled",
];

const statusLabels: Record<string, string> = {
  new: "Prospect",
  quoted: "Quoted",
  approved: "Approved",
  scheduled: "Scheduled",
  in_progress: "In Progress",
  on_hold: "On Hold",
  completed: "Completed",
  invoiced: "Invoiced",
  cancelled: "Cancelled",
};

const emptyForm = {
  building_id: "",
  job_number: "",
  title: "",
  description: "",
  status: "new",
  scheduled_start: "",
  scheduled_end: "",
  budget_amount: "",
};

function generateNextJobNumber(existingNumbers: string[]) {
  const highestNumber = existingNumbers.reduce((highest, number) => {
    const match = number.match(/^JOB-(\d+)$/i);
    return match ? Math.max(highest, Number(match[1])) : highest;
  }, 0);

  return `JOB-${String(highestNumber + 1).padStart(4, "0")}`;
}

function isWithinDays(dateValue: string, days: number) {
  const date = new Date(dateValue);
  const cutoff = new Date();
  cutoff.setDate(cutoff.getDate() - days);
  return date >= cutoff;
}

function isOlderThanDays(dateValue: string, days: number) {
  const date = new Date(dateValue);
  const cutoff = new Date();
  cutoff.setDate(cutoff.getDate() - days);
  return date < cutoff;
}

function formatDate(dateValue: string | null) {
  if (!dateValue) return "Not available";

  return new Date(dateValue).toLocaleDateString(undefined, {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

function formatRole(role: string) {
  return role.replace(/_/g, " ").replace(/\b\w/g, (letter) =>
    letter.toUpperCase()
  );
}

export default function JobsPage() {
  const supabase = useMemo(() => createClient(), []);

  const [memberships, setMemberships] = useState<Membership[]>([]);
  const [workspaces, setWorkspaces] = useState<Membership[]>([]);
  const [companyId, setCompanyId] = useState("");
  const [buildings, setBuildings] = useState<Building[]>([]);
  const [jobs, setJobs] = useState<Job[]>([]);
  const [jobAssignments, setJobAssignments] = useState<JobAssignment[]>([]);
  const [form, setForm] = useState(emptyForm);

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [ageFilter, setAgeFilter] = useState("all");
  const [assignedToFilter, setAssignedToFilter] = useState("all");
  const [lastTouchedFilter, setLastTouchedFilter] = useState("all");

  const [showForm, setShowForm] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

const activeMembership = workspaces.find(
  (membership) => membership.company_id === companyId
);

  const companyName =
    activeMembership?.companies?.name ?? "Your company";

  const selectedBuilding = buildings.find(
    (building) => building.id === form.building_id
  );

  const employees = useMemo<JobTeamMember[]>(() => {
    return memberships
      .filter((membership) => membership.company_id === companyId)
      .map((membership) => ({
        user_id: membership.user_id,
        full_name:
          membership.profiles?.full_name?.trim() || "Unnamed employee",
        role: membership.role,
      }))
      .sort((a, b) => a.full_name.localeCompare(b.full_name));
  }, [memberships, companyId]);

  const employeeByUserId = useMemo(() => {
    return new Map(
      employees.map((employee) => [employee.user_id, employee])
    );
  }, [employees]);

  const assignmentsByJob = useMemo(() => {
    const result = new Map<string, JobTeamMember[]>();

    for (const assignment of jobAssignments) {
      const employee = employeeByUserId.get(assignment.user_id);
      if (!employee) continue;

      const current = result.get(assignment.job_id) ?? [];

      if (!current.some((person) => person.user_id === employee.user_id)) {
        current.push(employee);
      }

      result.set(assignment.job_id, current);
    }

    return result;
  }, [jobAssignments, employeeByUserId]);

  useEffect(() => {
  async function loadMemberships() {
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      window.location.href = "/auth";
      return;
    }

    // First, load the companies this user belongs to.
    const { data: workspaceData, error: workspaceError } = await supabase
      .from("company_memberships")
      .select("company_id,user_id,role,profiles(full_name),companies(name,slug)")
      .eq("user_id", user.id)
      .eq("active", true);

    if (workspaceError) {
      setError(workspaceError.message);
      setLoading(false);
      return;
    }

    const workspaceRows = (workspaceData ?? []) as unknown as Membership[];

    if (workspaceRows.length === 0) {
      setError("You do not have an active company workspace.");
      setLoading(false);
      return;
    }

    setWorkspaces(workspaceRows);
    setCompanyId(workspaceRows[0].company_id);

    // Now load every active employee belonging to those companies.
    const companyIds = workspaceRows.map((workspace) => workspace.company_id);

    const { data: employeeData, error: employeeError } = await supabase
      .from("company_memberships")
      .select("company_id,user_id,role,profiles(full_name),companies(name,slug)")
      .in("company_id", companyIds)
      .eq("active", true);

    if (employeeError) {
      setError(`Could not load company employees: ${employeeError.message}`);
      setLoading(false);
      return;
    }

    setMemberships((employeeData ?? []) as unknown as Membership[]);
  }

  void loadMemberships();
}, [supabase]);

  useEffect(() => {
    async function loadWorkspace() {
      if (!companyId) return;

      setLoading(true);
      setError("");
      setJobAssignments([]);

      const [buildingResult, jobResult, assignmentResult] =
        await Promise.all([
          supabase
            .from("buildings")
            .select("id,building_ref,name,currency")
            .eq("company_id", companyId)
            .order("name", { ascending: true }),

          supabase
            .from("jobs")
            .select(
              "id,company_id,building_id,job_number,title,description,status,scheduled_start,scheduled_end,budget_amount,currency,created_at,updated_at"
            )
            .eq("company_id", companyId)
            .order("created_at", { ascending: false }),

          supabase
            .from("job_assignments")
            .select("id,job_id,user_id,assigned_at")
            .eq("company_id", companyId),
        ]);

      if (buildingResult.error) {
        setError(buildingResult.error.message);
        setBuildings([]);
      } else {
        setBuildings((buildingResult.data ?? []) as Building[]);
      }

      if (jobResult.error) {
        setError(jobResult.error.message);
        setJobs([]);
      } else {
        const jobRows = (jobResult.data ?? []) as Job[];
        setJobs(jobRows);

        setForm((current) => ({
          ...current,
          job_number: generateNextJobNumber(
            jobRows.map((job) => job.job_number)
          ),
          building_id:
            current.building_id ||
            buildingResult.data?.[0]?.id ||
            "",
        }));
      }

      if (assignmentResult.error) {
        setError((current) =>
          current ||
          `Could not load job assignments: ${assignmentResult.error.message}`
        );
      } else {
        setJobAssignments(
          (assignmentResult.data ?? []) as JobAssignment[]
        );
      }

      setLoading(false);
    }

    void loadWorkspace();
  }, [companyId, supabase]);

  function updateField(
    field: keyof typeof emptyForm,
    value: string
  ) {
    setForm((current) => ({ ...current, [field]: value }));
  }

  async function addJob(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!companyId) {
      setError("No active company was selected.");
      return;
    }

    if (!form.building_id) {
      setError("Please select a building for this job.");
      return;
    }

    setSaving(true);
    setError("");
    setMessage("");

    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      setError("Your session has expired. Please sign in again.");
      setSaving(false);
      return;
    }

    const budget = form.budget_amount.trim();

    const { error: insertError } = await supabase
      .from("jobs")
      .insert({
        company_id: companyId,
        building_id: form.building_id,
        job_number: form.job_number.trim(),
        title: form.title.trim(),
        description: form.description.trim() || null,
        status: form.status,
        scheduled_start: form.scheduled_start || null,
        scheduled_end: form.scheduled_end || null,
        budget_amount: budget ? Number(budget) : null,
        created_by: user.id,
      });

    if (insertError) {
      if (insertError.code === "23505") {
        setError(
          "That job number is already in use. Please choose another number."
        );
      } else {
        setError(insertError.message);
      }

      setSaving(false);
      return;
    }

    const { data: jobData, error: jobLoadError } = await supabase
      .from("jobs")
      .select(
        "id,company_id,building_id,job_number,title,description,status,scheduled_start,scheduled_end,budget_amount,currency,created_at,updated_at"
      )
      .eq("company_id", companyId)
      .order("created_at", { ascending: false });

    if (jobLoadError) {
      setError(
        "The job was saved, but the directory could not be refreshed: " +
          jobLoadError.message
      );
    } else {
      const jobRows = (jobData ?? []) as Job[];
      setJobs(jobRows);
      setForm({
        ...emptyForm,
        building_id: form.building_id,
        job_number: generateNextJobNumber(
          jobRows.map((job) => job.job_number)
        ),
      });
      setShowForm(false);
      setMessage("Job successfully created.");
    }

    setSaving(false);
  }

  const filteredJobs = jobs.filter((job) => {
    const building = buildings.find(
      (item) => item.id === job.building_id
    );

    const assignedEmployees = assignmentsByJob.get(job.id) ?? [];

    const searchable = [
      job.job_number,
      job.title,
      job.description ?? "",
      building?.name ?? "",
      building?.building_ref ?? "",
      statusLabels[job.status] ?? job.status,
      ...assignedEmployees.map((employee) => employee.full_name),
      ...assignedEmployees.map((employee) => employee.role),
    ]
      .join(" ")
      .toLowerCase();

    const matchesSearch = searchable.includes(search.toLowerCase());

    const matchesStatus =
      statusFilter === "all" || job.status === statusFilter;

    let matchesAge = true;

    if (ageFilter === "under_30") {
      matchesAge = isWithinDays(job.created_at, 30);
    } else if (ageFilter === "30_90") {
      matchesAge =
        isOlderThanDays(job.created_at, 30) &&
        isWithinDays(job.created_at, 90);
    } else if (ageFilter === "3_6_months") {
      matchesAge =
        isOlderThanDays(job.created_at, 90) &&
        isWithinDays(job.created_at, 183);
    } else if (ageFilter === "6_12_months") {
      matchesAge =
        isOlderThanDays(job.created_at, 183) &&
        isWithinDays(job.created_at, 365);
    } else if (ageFilter === "over_1_year") {
      matchesAge = isOlderThanDays(job.created_at, 365);
    }

    const matchesAssignedTo =
      assignedToFilter === "all" ||
      assignedEmployees.some(
        (employee) => employee.user_id === assignedToFilter
      );

    let matchesLastTouched = true;

    if (lastTouchedFilter === "7") {
      matchesLastTouched = isWithinDays(job.updated_at, 7);
    } else if (lastTouchedFilter === "30") {
      matchesLastTouched = isWithinDays(job.updated_at, 30);
    } else if (lastTouchedFilter === "90") {
      matchesLastTouched = isWithinDays(job.updated_at, 90);
    } else if (lastTouchedFilter === "365") {
      matchesLastTouched = isWithinDays(job.updated_at, 365);
    }

    return (
      matchesSearch &&
      matchesStatus &&
      matchesAge &&
      matchesAssignedTo &&
      matchesLastTouched
    );
  });

  const hasActiveFilters =
    search.trim() !== "" ||
    statusFilter !== "all" ||
    ageFilter !== "all" ||
    assignedToFilter !== "all" ||
    lastTouchedFilter !== "all";

  function clearFilters() {
    setSearch("");
    setStatusFilter("all");
    setAgeFilter("all");
    setAssignedToFilter("all");
    setLastTouchedFilter("all");
  }

  function formatMoney(amount: number | null, currency: string) {
    if (amount == null) return "Not specified";

    try {
      return new Intl.NumberFormat("en-US", {
        style: "currency",
        currency,
      }).format(amount);
    } catch {
      return `${amount} ${currency}`;
    }
  }

  return (
    <div style={styles.app}>
      <Sidebar />

      <main style={styles.main}>
        <header style={styles.topbar}>
          <div>
            <div style={styles.breadcrumb}>Workspace / Jobs</div>
            <div style={styles.topCompany}>{companyName}</div>
          </div>
          <span style={styles.status}>● Workspace active</span>
        </header>

        <div style={styles.content}>
          <div style={styles.headingRow}>
            <div>
              <div style={styles.eyebrow}>JOB MANAGEMENT</div>
              <h1 style={styles.heading}>Jobs</h1>
              <p style={styles.subheading}>
                Create, schedule and manage roofing jobs.
              </p>
            </div>

            <button
              style={styles.primaryButton}
              onClick={() => {
                setShowForm(!showForm);
                setError("");
                setMessage("");
              }}
            >
              {showForm ? "Cancel" : "+ Create Job"}
            </button>
          </div>

          {workspaces.length > 1 && (
            <div style={styles.panel}>
              <label style={styles.label}>Company workspace</label>
              <select
                value={companyId}
                onChange={(event) => {
                  setCompanyId(event.target.value);
                  setForm(emptyForm);
                  clearFilters();
                }}
                style={styles.input}
              >
                {workspaces.map((membership) => (
                  <option
                    key={membership.company_id}
                    value={membership.company_id}
                  >
                    {membership.companies?.name ?? "Company"}
                  </option>
                ))}
              </select>
            </div>
          )}

          {error && <div style={styles.error}>{error}</div>}
          {message && <div style={styles.success}>{message}</div>}

          {showForm && (
            <section style={styles.panel}>
              <h2 style={styles.panelTitle}>Create a new job</h2>
              <p style={styles.panelSubtitle}>
                Select a building and enter the job details.
              </p>

              {buildings.length === 0 ? (
                <div style={styles.empty}>
                  <h3>No buildings available</h3>
                  <p>
                    Create a building profile before creating a job.
                  </p>
                  <Link href="/buildings" style={styles.inlineLink}>
                    Go to Buildings →
                  </Link>
                </div>
              ) : (
                <form onSubmit={addJob}>
                  <h3 style={styles.sectionTitle}>Job information</h3>

                  <div style={styles.formGrid}>
                    <div>
                      <label style={styles.label}>Building *</label>
                      <select
                        required
                        value={form.building_id}
                        onChange={(event) =>
                          updateField("building_id", event.target.value)
                        }
                        style={styles.input}
                      >
                        <option value="">Select a building</option>
                        {buildings.map((building) => (
                          <option key={building.id} value={building.id}>
                            {building.building_ref} — {building.name}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label style={styles.label}>Job number *</label>
                      <input
                        required
                        value={form.job_number}
                        onChange={(event) =>
                          updateField("job_number", event.target.value)
                        }
                        style={styles.input}
                      />
                      <div style={styles.helpText}>
                        Generated automatically. You can edit it.
                      </div>
                    </div>

                    <div style={styles.fullWidth}>
                      <label style={styles.label}>Job title *</label>
                      <input
                        required
                        value={form.title}
                        onChange={(event) =>
                          updateField("title", event.target.value)
                        }
                        placeholder="e.g. Warehouse roof replacement"
                        style={styles.input}
                      />
                    </div>

                    <div style={styles.fullWidth}>
                      <label style={styles.label}>Description</label>
                      <textarea
                        value={form.description}
                        onChange={(event) =>
                          updateField("description", event.target.value)
                        }
                        placeholder="Describe the work to be completed..."
                        style={styles.textarea}
                      />
                    </div>
                  </div>

                  <h3 style={styles.sectionTitle}>Schedule and budget</h3>

                  <div style={styles.formGrid}>
                    <div>
                      <label style={styles.label}>Job status</label>
                      <select
                        value={form.status}
                        onChange={(event) =>
                          updateField("status", event.target.value)
                        }
                        style={styles.input}
                      >
                        {statuses.map((status) => (
                          <option key={status} value={status}>
                            {statusLabels[status]}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label style={styles.label}>Building currency</label>
                      <input
                        value={
                          selectedBuilding?.currency ??
                          "Select a building first"
                        }
                        readOnly
                        style={styles.readOnlyInput}
                      />
                      <div style={styles.helpText}>
                        New jobs inherit their currency from the building.
                      </div>
                    </div>

                    <div>
                      <label style={styles.label}>Scheduled start</label>
                      <input
                        type="date"
                        value={form.scheduled_start}
                        onChange={(event) =>
                          updateField("scheduled_start", event.target.value)
                        }
                        style={styles.input}
                      />
                    </div>

                    <div>
                      <label style={styles.label}>Scheduled end</label>
                      <input
                        type="date"
                        value={form.scheduled_end}
                        onChange={(event) =>
                          updateField("scheduled_end", event.target.value)
                        }
                        style={styles.input}
                      />
                    </div>

                    <div>
                      <label style={styles.label}>Budget amount</label>
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        value={form.budget_amount}
                        onChange={(event) =>
                          updateField("budget_amount", event.target.value)
                        }
                        placeholder="0.00"
                        style={styles.input}
                      />
                    </div>
                  </div>

                  <div style={styles.formActions}>
                    <button
                      type="button"
                      style={styles.cancelButton}
                      onClick={() => setShowForm(false)}
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={saving}
                      style={styles.primaryButton}
                    >
                      {saving ? "Saving..." : "Create Job"}
                    </button>
                  </div>
                </form>
              )}
            </section>
          )}

          <section style={styles.panel}>
            <div style={styles.listHeader}>
              <div>
                <h2 style={styles.panelTitle}>Job directory</h2>
                <p style={styles.panelSubtitle}>
                  Showing {filteredJobs.length} of {jobs.length} job
                  {jobs.length === 1 ? "" : "s"} in this workspace
                </p>
              </div>
            </div>

            <div style={styles.filters}>
              <input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search jobs, buildings or employees..."
                style={styles.search}
              />

              <select
                value={statusFilter}
                onChange={(event) => setStatusFilter(event.target.value)}
                style={styles.filterSelect}
              >
                <option value="all">All statuses</option>
                {statuses.map((status) => (
                  <option key={status} value={status}>
                    {statusLabels[status]}
                  </option>
                ))}
              </select>

              <select
                value={ageFilter}
                onChange={(event) => setAgeFilter(event.target.value)}
                style={styles.filterSelect}
              >
                <option value="all">All job ages</option>
                <option value="under_30">Under 30 days</option>
                <option value="30_90">30–90 days</option>
                <option value="3_6_months">3–6 months</option>
                <option value="6_12_months">6–12 months</option>
                <option value="over_1_year">Over 1 year</option>
              </select>

              <select
                value={assignedToFilter}
                onChange={(event) =>
                  setAssignedToFilter(event.target.value)
                }
                style={styles.filterSelect}
              >
                <option value="all">All employees</option>
                {employees.map((employee) => (
                  <option key={employee.user_id} value={employee.user_id}>
                    {employee.full_name}
                  </option>
                ))}
              </select>

              <select
                value={lastTouchedFilter}
                onChange={(event) =>
                  setLastTouchedFilter(event.target.value)
                }
                style={styles.filterSelect}
              >
                <option value="all">Any last touched</option>
                <option value="7">Touched within 7 days</option>
                <option value="30">Touched within 30 days</option>
                <option value="90">Touched within 90 days</option>
                <option value="365">Touched within 1 year</option>
              </select>

              {hasActiveFilters && (
                <button
                  type="button"
                  style={styles.clearButton}
                  onClick={clearFilters}
                >
                  Clear filters
                </button>
              )}
            </div>

            {loading ? (
              <p style={styles.panelSubtitle}>Loading jobs...</p>
            ) : filteredJobs.length === 0 ? (
              <div style={styles.empty}>
                <div style={styles.emptyIcon}>▤</div>
                <h3>
                  {hasActiveFilters ? "No matching jobs" : "No jobs yet"}
                </h3>
                <p>
                  {hasActiveFilters
                    ? "Try changing your search or filters."
                    : "Create your first job and link it to a building."}
                </p>
                {hasActiveFilters ? (
                  <button
                    type="button"
                    style={styles.cancelButton}
                    onClick={clearFilters}
                  >
                    Clear filters
                  </button>
                ) : (
                  <button
                    style={styles.primaryButton}
                    onClick={() => setShowForm(true)}
                  >
                    + Create your first job
                  </button>
                )}
              </div>
            ) : (
              <div style={styles.jobList}>
                {filteredJobs.map((job) => {
                  const building = buildings.find(
                    (item) => item.id === job.building_id
                  );

                  const assignedEmployees =
                    assignmentsByJob.get(job.id) ?? [];

                  return (
                    <Link
                      key={job.id}
                      href={`/jobs/${job.id}`}
                      style={{
                        ...styles.jobCard,
                        textDecoration: "none",
                        color: "inherit",
                        cursor: "pointer",
                      }}
                    >
                      <div style={styles.jobIcon}>▤</div>

                      <div style={styles.jobInfo}>
                        <div style={styles.jobTitle}>{job.title}</div>
                        <div style={styles.jobNumber}>{job.job_number}</div>
                        <div style={styles.jobBuilding}>
                          {building
                            ? `${building.building_ref} — ${building.name}`
                            : "Building"}
                        </div>

                        <div style={styles.assignedSection}>
                          <span style={styles.assignedLabel}>
                            Assigned to:
                          </span>
                          {assignedEmployees.length > 0 ? (
                            <div style={styles.assignedNames}>
                              {assignedEmployees.map((employee) => (
                                <span
                                  key={employee.user_id}
                                  style={styles.employeeTag}
                                >
                                  {employee.full_name}
                                  <span style={styles.employeeRole}>
                                    {formatRole(employee.role)}
                                  </span>
                                </span>
                              ))}
                            </div>
                          ) : (
                            <span style={styles.unassigned}>
                              No employees assigned
                            </span>
                          )}
                        </div>
                      </div>

                      <div style={styles.jobMeta}>
                        <span style={styles.statusBadge}>
                          {statusLabels[job.status] ?? job.status}
                        </span>
                        <div style={styles.jobBudget}>
                          {formatMoney(job.budget_amount, job.currency)}
                        </div>
                        <div style={styles.jobCurrency}>
                          Currency: {job.currency}
                        </div>
                        <div style={styles.jobDate}>
                          Created: {formatDate(job.created_at)}
                        </div>
                        <div style={styles.jobDate}>
                          Last touched: {formatDate(job.updated_at)}
                        </div>
                      </div>
                    </Link>
                  );
                })}
              </div>
            )}
          </section>

          <footer style={styles.footer}>
            ROOFCORE CRM · ROOFING OPERATIONS MANAGEMENT
          </footer>
        </div>
      </main>
    </div>
  );
}

const styles: Record<string, React.CSSProperties> = {
  app: {
    minHeight: "100vh",
    display: "flex",
    background: "#f4f6f9",
    color: "#182b40",
    fontFamily: "Inter, system-ui, sans-serif",
  },
  main: { flex: 1, minWidth: 0 },
  topbar: {
    minHeight: 70,
    padding: "15px 35px",
    background: "#fff",
    borderBottom: "1px solid #e3e8ee",
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    gap: 12,
  },
  breadcrumb: { color: "#8190a0", fontSize: 11 },
  topCompany: { fontSize: 13, fontWeight: 700, marginTop: 4 },
  status: {
    fontSize: 11,
    color: "#18794e",
    background: "#eaf6ef",
    padding: "8px 11px",
    borderRadius: 20,
    whiteSpace: "nowrap",
  },
  content: { maxWidth: 1250, margin: "0 auto", padding: "35px 35px 20px" },
  headingRow: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    gap: 15,
    marginBottom: 27,
  },
  eyebrow: {
    fontSize: 10,
    color: "#23845d",
    fontWeight: 800,
    letterSpacing: 1.7,
  },
  heading: { fontSize: 28, margin: "7px 0", letterSpacing: -0.8 },
  subheading: { fontSize: 13, color: "#788797", margin: 0 },
  primaryButton: {
    background: "#176b4d",
    color: "white",
    padding: "11px 16px",
    border: 0,
    borderRadius: 7,
    cursor: "pointer",
    fontWeight: 700,
    fontSize: 12,
  },
  panel: {
    background: "#fff",
    border: "1px solid #e3e8ee",
    borderRadius: 12,
    padding: 22,
    marginBottom: 18,
  },
  panelTitle: { fontSize: 15, fontWeight: 750, margin: 0 },
  panelSubtitle: { fontSize: 11, color: "#8190a0", marginTop: 5 },
  sectionTitle: {
    fontSize: 13,
    margin: "25px 0 14px",
    paddingBottom: 9,
    borderBottom: "1px solid #edf0f3",
  },
  formGrid: {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))",
    gap: 15,
    marginTop: 15,
  },
  fullWidth: { gridColumn: "1 / -1" },
  label: {
    display: "block",
    fontSize: 11,
    fontWeight: 700,
    color: "#536477",
    marginBottom: 6,
  },
  input: {
    width: "100%",
    boxSizing: "border-box",
    padding: "11px 12px",
    border: "1px solid #dce3e9",
    borderRadius: 7,
    fontSize: 12,
    background: "#fff",
    color: "#182b40",
  },
  readOnlyInput: {
    width: "100%",
    boxSizing: "border-box",
    padding: "11px 12px",
    border: "1px solid #dce3e9",
    borderRadius: 7,
    fontSize: 12,
    background: "#f4f6f9",
    color: "#536477",
  },
  textarea: {
    width: "100%",
    minHeight: 85,
    boxSizing: "border-box",
    padding: 12,
    border: "1px solid #dce3e9",
    borderRadius: 7,
    fontSize: 12,
    fontFamily: "inherit",
    resize: "vertical",
    marginTop: 5,
  },
  helpText: { fontSize: 10, color: "#8190a0", marginTop: 5 },
  formActions: {
    display: "flex",
    justifyContent: "flex-end",
    gap: 10,
    marginTop: 22,
  },
  cancelButton: {
    background: "#fff",
    color: "#536477",
    padding: "10px 15px",
    border: "1px solid #dce3e9",
    borderRadius: 7,
    cursor: "pointer",
  },
  listHeader: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    gap: 15,
    paddingBottom: 18,
    borderBottom: "1px solid #edf0f3",
  },
  filters: {
    display: "flex",
    gap: 10,
    margin: "18px 0",
    flexWrap: "wrap",
  },
  search: {
    flex: 1,
    minWidth: 220,
    padding: "10px 12px",
    border: "1px solid #dce3e9",
    borderRadius: 7,
    fontSize: 12,
  },
  filterSelect: {
    padding: "10px 12px",
    border: "1px solid #dce3e9",
    borderRadius: 7,
    fontSize: 12,
    background: "#fff",
    minWidth: 145,
  },
  clearButton: {
    padding: "10px 12px",
    border: "1px solid #dce3e9",
    borderRadius: 7,
    fontSize: 12,
    background: "#f4f6f9",
    color: "#536477",
    cursor: "pointer",
  },
  jobList: { display: "grid" },
  jobCard: {
    display: "flex",
    alignItems: "center",
    gap: 14,
    padding: "17px 12px",
    borderBottom: "1px solid #edf0f3",
  },
  jobIcon: {
    width: 42,
    height: 42,
    flexShrink: 0,
    borderRadius: 9,
    background: "#eaf5ef",
    color: "#23845d",
    display: "grid",
    placeItems: "center",
    fontSize: 21,
  },
  jobInfo: { flex: 1, minWidth: 0 },
  jobTitle: { fontSize: 13, fontWeight: 700 },
  jobNumber: { fontSize: 10, color: "#23845d", marginTop: 3 },
  jobBuilding: { fontSize: 11, color: "#8190a0", marginTop: 5 },
  assignedSection: {
    display: "flex",
    flexWrap: "wrap",
    alignItems: "center",
    gap: 6,
    marginTop: 9,
  },
  assignedLabel: {
    fontSize: 10,
    color: "#536477",
    fontWeight: 700,
  },
  assignedNames: {
    display: "flex",
    flexWrap: "wrap",
    gap: 5,
  },
  employeeTag: {
    display: "inline-flex",
    alignItems: "center",
    gap: 5,
    background: "#eef5f1",
    color: "#176b4d",
    borderRadius: 5,
    padding: "4px 7px",
    fontSize: 10,
    fontWeight: 700,
  },
  employeeRole: {
    color: "#708477",
    fontSize: 9,
    fontWeight: 500,
  },
  unassigned: {
    color: "#9aa6b2",
    fontSize: 10,
    fontStyle: "italic",
  },
  jobMeta: { textAlign: "right", fontSize: 11, color: "#536477" },
  statusBadge: {
    display: "inline-block",
    background: "#eef2f6",
    color: "#536477",
    padding: "5px 8px",
    borderRadius: 5,
    fontSize: 10,
    fontWeight: 700,
  },
  jobBudget: { marginTop: 7, fontWeight: 700 },
  jobCurrency: { color: "#8190a0", marginTop: 3, fontSize: 10 },
  jobDate: { color: "#8190a0", marginTop: 4, fontSize: 10 },
  empty: { textAlign: "center", padding: "35px 10px", color: "#536477" },
  emptyIcon: { fontSize: 30, color: "#23845d" },
  inlineLink: { color: "#176b4d", fontSize: 12, fontWeight: 700 },
  error: {
    background: "#fff0ef",
    color: "#b42318",
    padding: 13,
    borderRadius: 8,
    marginBottom: 18,
    fontSize: 12,
  },
  success: {
    background: "#eaf6ef",
    color: "#18794e",
    padding: 13,
    borderRadius: 8,
    marginBottom: 18,
    fontSize: 12,
  },
  footer: {
    textAlign: "center",
    color: "#9aa6b2",
    fontSize: 9,
    letterSpacing: 1,
    padding: "20px 0",
  },
};
