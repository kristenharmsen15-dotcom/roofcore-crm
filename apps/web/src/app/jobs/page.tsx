
"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import Link from "next/link";
import { createClient } from "../../lib/supabase";

type Membership = {
  company_id: string;
  role: string;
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
  new: "New",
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

export default function JobsPage() {
  const supabase = useMemo(() => createClient(), []);

  const [memberships, setMemberships] = useState<Membership[]>([]);
  const [companyId, setCompanyId] = useState("");
  const [buildings, setBuildings] = useState<Building[]>([]);
  const [jobs, setJobs] = useState<Job[]>([]);
  const [form, setForm] = useState(emptyForm);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [showForm, setShowForm] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const activeMembership = memberships.find(
    (membership) => membership.company_id === companyId
  );

  const companyName =
    activeMembership?.companies?.name ?? "Your company";

  const selectedBuilding = buildings.find(
    (building) => building.id === form.building_id
  );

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

      const { data, error: membershipError } = await supabase
        .from("company_memberships")
        .select("company_id,role,companies(name,slug)")
        .eq("user_id", user.id)
        .eq("active", true);

      if (membershipError) {
        setError(membershipError.message);
        setLoading(false);
        return;
      }

      const rows = (data ?? []) as unknown as Membership[];
      setMemberships(rows);

      if (rows.length > 0) {
        setCompanyId(rows[0].company_id);
      } else {
        setError("You do not have an active company workspace.");
        setLoading(false);
      }
    }

    void loadMemberships();
  }, [supabase]);

  useEffect(() => {
    async function loadWorkspace() {
      if (!companyId) return;

      setLoading(true);
      setError("");

      const [buildingResult, jobResult] = await Promise.all([
        supabase
          .from("buildings")
          .select("id,building_ref,name,currency")
          .eq("company_id", companyId)
          .order("name", { ascending: true }),

        supabase
          .from("jobs")
          .select(
            "id,company_id,building_id,job_number,title,description,status,scheduled_start,scheduled_end,budget_amount,currency,created_at"
          )
          .eq("company_id", companyId)
          .order("created_at", { ascending: false }),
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
        "id,company_id,building_id,job_number,title,description,status,scheduled_start,scheduled_end,budget_amount,currency,created_at"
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

    const searchable = [
      job.job_number,
      job.title,
      job.description ?? "",
      building?.name ?? "",
      building?.building_ref ?? "",
      statusLabels[job.status] ?? job.status,
    ]
      .join(" ")
      .toLowerCase();

    const matchesSearch = searchable.includes(search.toLowerCase());
    const matchesStatus =
      statusFilter === "all" || job.status === statusFilter;

    return matchesSearch && matchesStatus;
  });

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
      <aside style={styles.sidebar}>
        <Link href="/dashboard" style={styles.brand}>
          <div style={styles.brandIcon}>R</div>
          <div>
            <div style={styles.brandName}>ROOFCORE</div>
            <div style={styles.brandSubtitle}>ROOFING MANAGEMENT</div>
          </div>
        </Link>

        <div style={styles.navLabel}>WORKSPACE</div>

        <nav style={styles.nav}>
          <Link href="/dashboard" style={styles.navItem}>
            <span style={styles.navIcon}>⌂</span> Dashboard
          </Link>
          <Link href="/buildings" style={styles.navItem}>
            <span style={styles.navIcon}>▦</span> Buildings
          </Link>
          <Link href="/jobs" style={styles.navActive}>
            <span style={styles.navIcon}>▤</span> Jobs
          </Link>
          <div style={styles.navItem}>
            <span style={styles.navIcon}>♙</span> Employees
            <span style={styles.soon}>Soon</span>
          </div>
          <div style={styles.navItem}>
            <span style={styles.navIcon}>◷</span> Time Tracking
            <span style={styles.soon}>Soon</span>
          </div>
          <div style={styles.navItem}>
            <span style={styles.navIcon}>▧</span> Documents
            <span style={styles.soon}>Soon</span>
          </div>
        </nav>

        <div style={styles.sidebarBottom}>
          <div style={styles.profile}>
            <div style={styles.avatar}>R</div>
            <div>
              <div style={styles.profileName}>{companyName}</div>
              <div style={styles.profileRole}>
                {activeMembership?.role ?? "Member"}
              </div>
            </div>
          </div>
          <Link href="/dashboard" style={styles.backLink}>
            ← Back to dashboard
          </Link>
        </div>
      </aside>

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

          {memberships.length > 1 && (
            <div style={styles.panel}>
              <label style={styles.label}>Company workspace</label>
              <select
                value={companyId}
                onChange={(event) => {
                  setCompanyId(event.target.value);
                  setForm(emptyForm);
                }}
                style={styles.input}
              >
                {memberships.map((membership) => (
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
                  {jobs.length} job{jobs.length === 1 ? "" : "s"} in this workspace
                </p>
              </div>
            </div>

            <div style={styles.filters}>
              <input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search jobs..."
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
            </div>

            {loading ? (
              <p style={styles.panelSubtitle}>Loading jobs...</p>
            ) : filteredJobs.length === 0 ? (
              <div style={styles.empty}>
                <div style={styles.emptyIcon}>▤</div>
                <h3>{search || statusFilter !== "all" ? "No matching jobs" : "No jobs yet"}</h3>
                <p>
                  {search || statusFilter !== "all"
                    ? "Try changing your search or status filter."
                    : "Create your first job and link it to a building."}
                </p>
                {!search && statusFilter === "all" && (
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
  sidebar: {
    width: 250,
    flexShrink: 0,
    background: "#172b43",
    color: "#fff",
    minHeight: "100vh",
    padding: "25px 16px",
    display: "flex",
    flexDirection: "column",
    boxSizing: "border-box",
  },
  brand: {
    display: "flex",
    alignItems: "center",
    gap: 12,
    padding: "0 9px 35px",
    color: "white",
    textDecoration: "none",
  },
  brandIcon: {
    width: 40,
    height: 40,
    borderRadius: 10,
    background: "#23845d",
    display: "grid",
    placeItems: "center",
    fontSize: 22,
    fontWeight: 800,
  },
  brandName: { fontWeight: 800, fontSize: 17, letterSpacing: 1.5 },
  brandSubtitle: {
    fontSize: 9,
    color: "#a9b8c8",
    letterSpacing: 1.2,
    marginTop: 3,
  },
  navLabel: {
    fontSize: 10,
    letterSpacing: 1.5,
    color: "#91a4b9",
    padding: "0 12px",
    marginBottom: 10,
    fontWeight: 700,
  },
  nav: { display: "grid", gap: 5 },
  navItem: {
    color: "#d9e3ed",
    textDecoration: "none",
    display: "flex",
    alignItems: "center",
    gap: 12,
    padding: "12px 13px",
    borderRadius: 8,
    fontSize: 13,
  },
  navActive: {
    background: "#29425e",
    color: "#fff",
    fontWeight: 700,
    textDecoration: "none",
    display: "flex",
    alignItems: "center",
    gap: 12,
    padding: "12px 13px",
    borderRadius: 8,
    fontSize: 13,
  },
  navIcon: { width: 19, textAlign: "center", fontSize: 17 },
  soon: {
    marginLeft: "auto",
    fontSize: 9,
    color: "#9eafc1",
    border: "1px solid #53687e",
    padding: "2px 5px",
    borderRadius: 4,
  },
  sidebarBottom: { marginTop: "auto" },
  profile: {
    display: "flex",
    alignItems: "center",
    gap: 10,
    borderTop: "1px solid #3a5068",
    marginTop: 24,
    padding: "20px 5px 12px",
  },
  avatar: {
    width: 34,
    height: 34,
    borderRadius: "50%",
    background: "#23845d",
    display: "grid",
    placeItems: "center",
    fontWeight: 700,
  },
  profileName: { fontSize: 11, fontWeight: 700 },
  profileRole: {
    fontSize: 10,
    color: "#a9b8c8",
    marginTop: 3,
    textTransform: "capitalize",
  },
  backLink: {
    color: "#b9c8d7",
    fontSize: 11,
    textDecoration: "none",
    display: "block",
    padding: "12px 5px",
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
    minWidth: 180,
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
