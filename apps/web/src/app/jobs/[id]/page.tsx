
"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { createClient } from "../../../lib/supabase";

type Membership = {
  company_id: string;
  role: string;
  companies: { name: string; slug: string } | null;
};

type Building = {
  id: string;
  building_ref: string;
  name: string;
  address: Record<string, string> | null;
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

type JobForm = {
  job_number: string;
  title: string;
  description: string;
  status: string;
  scheduled_start: string;
  scheduled_end: string;
  budget_amount: string;
};

const emptyForm: JobForm = {
  job_number: "",
  title: "",
  description: "",
  status: "new",
  scheduled_start: "",
  scheduled_end: "",
  budget_amount: "",
};

export default function JobProfilePage() {
  const params = useParams();
  const jobId = params.id as string;
  const supabase = useMemo(() => createClient(), []);

  const [memberships, setMemberships] = useState<Membership[]>([]);
  const [job, setJob] = useState<Job | null>(null);
  const [building, setBuilding] = useState<Building | null>(null);
  const [form, setForm] = useState<JobForm>(emptyForm);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const companyName =
    memberships.find((item) => item.company_id === job?.company_id)
      ?.companies?.name ?? "Your company";

  useEffect(() => {
    async function loadJob() {
      setLoading(true);
      setError("");

      const {
        data: { user },
        error: authError,
      } = await supabase.auth.getUser();

      if (authError || !user) {
        window.location.href = "/auth";
        return;
      }

      const { data: membershipData, error: membershipError } =
        await supabase
          .from("company_memberships")
          .select("company_id,role,companies(name,slug)")
          .eq("user_id", user.id)
          .eq("active", true);

      if (membershipError) {
        setError(membershipError.message);
        setLoading(false);
        return;
      }

      const membershipRows = (membershipData ?? []) as unknown as Membership[];
      setMemberships(membershipRows);

      const companyIds = membershipRows.map((item) => item.company_id);

      if (companyIds.length === 0) {
        setError("You do not have access to an active company workspace.");
        setLoading(false);
        return;
      }

      const { data: jobData, error: jobError } = await supabase
        .from("jobs")
        .select(
          "id,company_id,building_id,job_number,title,description,status,scheduled_start,scheduled_end,budget_amount,currency,created_at"
        )
        .eq("id", jobId)
        .in("company_id", companyIds)
        .maybeSingle();

      if (jobError) {
        setError(jobError.message);
        setLoading(false);
        return;
      }

      if (!jobData) {
        setError("Job not found, or you do not have permission to access it.");
        setLoading(false);
        return;
      }

      const record = jobData as Job;
      setJob(record);

      setForm({
        job_number: record.job_number ?? "",
        title: record.title ?? "",
        description: record.description ?? "",
        status: record.status ?? "new",
        scheduled_start: record.scheduled_start ?? "",
        scheduled_end: record.scheduled_end ?? "",
        budget_amount:
          record.budget_amount != null
            ? String(record.budget_amount)
            : "",
      });

      const { data: buildingData, error: buildingError } =
        await supabase
          .from("buildings")
          .select("id,building_ref,name,address,currency")
          .eq("id", record.building_id)
          .eq("company_id", record.company_id)
          .maybeSingle();

      if (buildingError) {
        setError(buildingError.message);
      } else {
        setBuilding(buildingData as Building | null);
      }

      setLoading(false);
    }

    if (jobId) {
      void loadJob();
    }
  }, [jobId, supabase]);

  function updateField(field: keyof JobForm, value: string) {
    setForm((current) => ({ ...current, [field]: value }));
  }

  async function saveJob(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!job) return;

    setSaving(true);
    setError("");
    setMessage("");

    const budget = form.budget_amount.trim();

    if (budget && (!Number.isFinite(Number(budget)) || Number(budget) < 0)) {
      setError("Please enter a valid non-negative budget amount.");
      setSaving(false);
      return;
    }

    if (
      form.scheduled_start &&
      form.scheduled_end &&
      form.scheduled_end < form.scheduled_start
    ) {
      setError("The scheduled end date cannot be before the start date.");
      setSaving(false);
      return;
    }

    const { data, error: updateError } = await supabase
      .from("jobs")
      .update({
        job_number: form.job_number.trim(),
        title: form.title.trim(),
        description: form.description.trim() || null,
        status: form.status,
        scheduled_start: form.scheduled_start || null,
        scheduled_end: form.scheduled_end || null,
        budget_amount: budget ? Number(budget) : null,
        updated_at: new Date().toISOString(),
      })
      .eq("id", job.id)
      .eq("company_id", job.company_id)
      .select(
        "id,company_id,building_id,job_number,title,description,status,scheduled_start,scheduled_end,budget_amount,currency,created_at"
      )
      .single();

    if (updateError) {
      if (updateError.code === "23505") {
        setError("That job number is already in use in this company.");
      } else {
        setError(updateError.message);
      }
      setSaving(false);
      return;
    }

    const updatedJob = data as Job;
    setJob(updatedJob);
    setMessage("Job profile successfully updated.");
    setSaving(false);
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

  if (loading) {
    return (
      <main style={styles.loading}>
        <p>Loading job profile...</p>
      </main>
    );
  }

  if (!job) {
    return (
      <main style={styles.loading}>
        <h1>Job unavailable</h1>
        {error && <p style={styles.error}>{error}</p>}
        <Link href="/jobs" style={styles.backLink}>
          ← Back to Jobs
        </Link>
      </main>
    );
  }

  const address = building?.address ?? {};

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
                {memberships.find(
                  (item) => item.company_id === job.company_id
                )?.role ?? "Member"}
              </div>
            </div>
          </div>
          <Link href="/jobs" style={styles.backLink}>
            ← Back to job directory
          </Link>
        </div>
      </aside>

      <main style={styles.main}>
        <header style={styles.topbar}>
          <div>
            <div style={styles.breadcrumb}>
              Workspace / Jobs / {job.job_number}
            </div>
            <div style={styles.topCompany}>{companyName}</div>
          </div>
          <span style={styles.status}>● Workspace active</span>
        </header>

        <div style={styles.content}>
          <div style={styles.headingRow}>
            <div>
              <div style={styles.eyebrow}>JOB PROFILE</div>
              <h1 style={styles.heading}>{job.title}</h1>
              <p style={styles.subheading}>{job.job_number}</p>
            </div>
            <Link href="/jobs" style={styles.returnButton}>
              ← All Jobs
            </Link>
          </div>

          {error && <div style={styles.error}>{error}</div>}
          {message && <div style={styles.success}>{message}</div>}

          <div style={styles.summaryGrid}>
            <section style={styles.summaryCard}>
              <div style={styles.summaryLabel}>JOB STATUS</div>
              <div style={styles.summaryValue}>
                {statusLabels[job.status] ?? job.status}
              </div>
            </section>
            <section style={styles.summaryCard}>
              <div style={styles.summaryLabel}>JOB BUDGET</div>
              <div style={styles.summaryValue}>
                {formatMoney(job.budget_amount, job.currency)}
              </div>
            </section>
            <section style={styles.summaryCard}>
              <div style={styles.summaryLabel}>CURRENCY</div>
              <div style={styles.summaryValue}>{job.currency}</div>
            </section>
          </div>

          <section style={styles.panel}>
            <h2 style={styles.panelTitle}>Associated building</h2>

            {building ? (
              <div style={styles.buildingCard}>
                <div>
                  <div style={styles.buildingName}>{building.name}</div>
                  <div style={styles.buildingRef}>
                    {building.building_ref}
                  </div>
                  <div style={styles.buildingAddress}>
                    {[
                      address.line1,
                      address.city,
                      address.postal_code,
                      address.country,
                    ]
                      .filter(Boolean)
                      .join(", ") || "No address entered"}
                  </div>
                  <div style={styles.buildingCurrency}>
                    Building currency: {building.currency}
                  </div>
                </div>
                <Link
                  href={`/buildings/${building.id}`}
                  style={styles.inlineLink}
                >
                  Open building →
                </Link>
              </div>
            ) : (
              <p style={styles.panelSubtitle}>
                Building information is unavailable.
              </p>
            )}
          </section>

          <section style={styles.panel}>
            <h2 style={styles.panelTitle}>Edit job information</h2>
            <p style={styles.panelSubtitle}>
              Update the job details, schedule, status and budget.
            </p>

            <form onSubmit={saveJob}>
              <h3 style={styles.sectionTitle}>Job information</h3>

              <div style={styles.formGrid}>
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
                </div>

                <div>
                  <label style={styles.label}>Job status *</label>
                  <select
                    required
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

                <div style={styles.fullWidth}>
                  <label style={styles.label}>Job title *</label>
                  <input
                    required
                    value={form.title}
                    onChange={(event) =>
                      updateField("title", event.target.value)
                    }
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
                    style={styles.textarea}
                  />
                </div>
              </div>

              <h3 style={styles.sectionTitle}>Schedule and budget</h3>

              <div style={styles.formGrid}>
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

                <div>
                  <label style={styles.label}>Job currency</label>
                  <input
                    value={job.currency}
                    readOnly
                    style={styles.readOnlyInput}
                  />
                  <div style={styles.helpText}>
                    Job currency is fixed when the job is created. Changing
                    the building currency will not change this job.
                  </div>
                </div>
              </div>

              <div style={styles.formActions}>
                <Link href="/jobs" style={styles.cancelButton}>
                  Cancel
                </Link>
                <button
                  type="submit"
                  disabled={saving}
                  style={styles.primaryButton}
                >
                  {saving ? "Saving..." : "Save changes"}
                </button>
              </div>
            </form>
          </section>

          <section style={styles.panel}>
            <h2 style={styles.panelTitle}>Job activity and records</h2>
            <p style={styles.panelSubtitle}>
              This area will hold the job's operational history as those
              modules are added.
            </p>

            <div style={styles.futureGrid}>
              <div style={styles.futureItem}>Inspections</div>
              <div style={styles.futureItem}>Maintenance history</div>
              <div style={styles.futureItem}>Photos and documents</div>
              <div style={styles.futureItem}>Time logs</div>
              <div style={styles.futureItem}>Materials and costs</div>
              <div style={styles.futureItem}>Employee assignments</div>
            </div>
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
  returnButton: {
    display: "inline-block",
    background: "#fff",
    color: "#176b4d",
    padding: "10px 14px",
    border: "1px solid #dce3e9",
    borderRadius: 7,
    textDecoration: "none",
    fontSize: 12,
    fontWeight: 700,
  },
  summaryGrid: {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fit, minmax(190px, 1fr))",
    gap: 14,
    marginBottom: 18,
  },
  summaryCard: {
    background: "#fff",
    border: "1px solid #e3e8ee",
    borderRadius: 10,
    padding: 18,
  },
  summaryLabel: {
    fontSize: 10,
    color: "#8190a0",
    fontWeight: 700,
    letterSpacing: 1,
  },
  summaryValue: {
    fontSize: 18,
    fontWeight: 750,
    marginTop: 9,
    color: "#182b40",
  },
  panel: {
    background: "#fff",
    border: "1px solid #e3e8ee",
    borderRadius: 12,
    padding: 22,
    marginBottom: 18,
  },
  panelTitle: { fontSize: 15, fontWeight: 750, margin: 0 },
  panelSubtitle: { fontSize: 11, color: "#8190a0", marginTop: 7 },
  buildingCard: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    gap: 15,
    padding: 16,
    background: "#f7f9fb",
    border: "1px solid #e7edf1",
    borderRadius: 9,
    marginTop: 15,
  },
  buildingName: { fontSize: 14, fontWeight: 700 },
  buildingRef: { fontSize: 11, color: "#23845d", marginTop: 4 },
  buildingAddress: { fontSize: 11, color: "#8190a0", marginTop: 6 },
  buildingCurrency: { fontSize: 10, color: "#536477", marginTop: 5 },
  inlineLink: {
    color: "#176b4d",
    fontSize: 11,
    fontWeight: 700,
    textDecoration: "none",
    whiteSpace: "nowrap",
  },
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
    minHeight: 100,
    boxSizing: "border-box",
    padding: 12,
    border: "1px solid #dce3e9",
    borderRadius: 7,
    fontSize: 12,
    fontFamily: "inherit",
    resize: "vertical",
  },
  helpText: { fontSize: 10, color: "#8190a0", marginTop: 5 },
  formActions: {
    display: "flex",
    justifyContent: "flex-end",
    gap: 10,
    marginTop: 22,
  },
  cancelButton: {
    display: "inline-flex",
    alignItems: "center",
    background: "#fff",
    color: "#536477",
    padding: "10px 15px",
    border: "1px solid #dce3e9",
    borderRadius: 7,
    cursor: "pointer",
    textDecoration: "none",
    fontSize: 12,
  },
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
  futureGrid: {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))",
    gap: 10,
    marginTop: 16,
  },
  futureItem: {
    background: "#f7f9fb",
    border: "1px solid #e7edf1",
    borderRadius: 8,
    padding: 13,
    color: "#536477",
    fontSize: 11,
  },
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
  loading: {
    minHeight: "100vh",
    display: "grid",
    placeContent: "center",
    fontFamily: "Inter, system-ui, sans-serif",
    color: "#536477",
  },
};
