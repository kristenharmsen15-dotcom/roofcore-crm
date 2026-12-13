
"use client";

import {
  useEffect,
  useMemo,
  useState,
  type CSSProperties,
  type FormEvent,
} from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { createClient } from "../../../lib/supabase";
import Sidebar from "../../../components/Sidebar";
import BuildingGeofenceEditor from "../../../components/BuildingGeofenceEditor";

type Membership = {
  company_id: string;
  user_id: string;
  role: string;
  profiles: { full_name: string | null } | null;
  companies: { name: string; slug: string } | null;
};

type Building = {
  id: string;
  company_id: string;
  currency: string;
  building_ref: string;
  name: string;
  address: Record<string, string>;
  roof_type: string | null;
  roof_area_m2: number | null;
  roof_details: Record<string, string>;
  site_instructions: string | null;
};

type BuildingForm = {
  building_ref: string;
  name: string;
  currency: string;
  line1: string;
  line2: string;
  city: string;
  postal_code: string;
  country: string;
  roof_type: string;
  roof_area_m2: string;
  material: string;
  details: string;
  site_instructions: string;
};

type Job = {
  id: string;
  job_number: string;
  title: string;
  description: string | null;
  status: string;
  scheduled_start: string | null;
  scheduled_end: string | null;
  updated_at: string;
};

type JobAssignment = {
  job_id: string;
  user_id: string;
};

const initialForm: BuildingForm = {
  building_ref: "",
  name: "",
  currency: "USD",
  line1: "",
  line2: "",
  city: "",
  postal_code: "",
  country: "",
  roof_type: "",
  roof_area_m2: "",
  material: "",
  details: "",
  site_instructions: "",
};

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

export default function BuildingProfilePage() {
  const params = useParams<{ id: string }>();
  const buildingId = params.id;
  const supabase = useMemo(() => createClient(), []);

  const [building, setBuilding] = useState<Building | null>(null);
  const [companyName, setCompanyName] = useState("Your company");
  const [role, setRole] = useState("Member");
  const [form, setForm] = useState<BuildingForm>(initialForm);

  const [jobs, setJobs] = useState<Job[]>([]);
  const [jobAssignments, setJobAssignments] = useState<JobAssignment[]>([]);
  const [employees, setEmployees] = useState<Membership[]>([]);

  const [informationExpanded, setInformationExpanded] = useState(true);
  const [loading, setLoading] = useState(true);
  const [jobsLoading, setJobsLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  useEffect(() => {
    async function loadBuilding() {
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
          .select("company_id,user_id,role,profiles(full_name),companies(name,slug)")
          .eq("user_id", user.id)
          .eq("active", true);

      if (membershipError) {
        setError(membershipError.message);
        setLoading(false);
        return;
      }

      const memberships = (membershipData ?? []) as unknown as Membership[];
      const companyIds = memberships.map((item) => item.company_id);

      if (companyIds.length === 0) {
        setError("You do not have an active company workspace.");
        setLoading(false);
        return;
      }

      const { data, error: buildingError } = await supabase
        .from("buildings")
        .select(
          "id,company_id,currency,building_ref,name,address,roof_type,roof_area_m2,roof_details,site_instructions"
        )
        .eq("id", buildingId)
        .in("company_id", companyIds)
        .maybeSingle();

      if (buildingError) {
        setError(buildingError.message);
        setLoading(false);
        return;
      }

      if (!data) {
        setError("Building not found, or you do not have access to it.");
        setLoading(false);
        return;
      }

      const record = data as Building;
      const membership = memberships.find(
        (item) => item.company_id === record.company_id
      );

      setBuilding(record);
      setCompanyName(membership?.companies?.name ?? "Your company");
      setRole(membership?.role ?? "Member");

      setForm({
        building_ref: record.building_ref ?? "",
        name: record.name ?? "",
        currency: record.currency ?? "USD",
        line1: record.address?.line1 ?? "",
        line2: record.address?.line2 ?? "",
        city: record.address?.city ?? "",
        postal_code: record.address?.postal_code ?? "",
        country: record.address?.country ?? "",
        roof_type: record.roof_type ?? "",
        roof_area_m2:
          record.roof_area_m2 != null
            ? String(record.roof_area_m2)
            : "",
        material: record.roof_details?.material ?? "",
        details: record.roof_details?.details ?? "",
        site_instructions: record.site_instructions ?? "",
      });

      setLoading(false);
      void loadBuildingJobs(record);
    }

    async function loadBuildingJobs(record: Building) {
      setJobsLoading(true);

      const [jobResult, employeeResult] = await Promise.all([
        supabase
          .from("jobs")
          .select(
            "id,job_number,title,description,status,scheduled_start,scheduled_end,updated_at"
          )
          .eq("company_id", record.company_id)
          .eq("building_id", record.id)
          .order("created_at", { ascending: false }),

        supabase
          .from("company_memberships")
          .select("company_id,user_id,role,profiles(full_name)")
          .eq("company_id", record.company_id)
          .eq("active", true),
      ]);

      if (jobResult.error) {
        setError((current) =>
          current || `Could not load building jobs: ${jobResult.error.message}`
        );
        setJobs([]);
        setJobsLoading(false);
        return;
      }

      if (employeeResult.error) {
        setError((current) =>
          current ||
          `Could not load employee details: ${employeeResult.error.message}`
        );
      }

      const loadedJobs = (jobResult.data ?? []) as Job[];
      const loadedEmployees = (employeeResult.data ?? []) as unknown as Membership[];

      setJobs(loadedJobs);
      setEmployees(loadedEmployees);

      if (loadedJobs.length > 0) {
        const { data: assignmentData, error: assignmentError } =
          await supabase
            .from("job_assignments")
            .select("job_id,user_id")
            .eq("company_id", record.company_id)
            .in(
              "job_id",
              loadedJobs.map((job) => job.id)
            );

        if (assignmentError) {
          setError((current) =>
            current ||
            `Could not load job assignments: ${assignmentError.message}`
          );
        } else {
          setJobAssignments(
            (assignmentData ?? []) as JobAssignment[]
          );
        }
      } else {
        setJobAssignments([]);
      }

      setJobsLoading(false);
    }

    void loadBuilding();
  }, [buildingId, supabase]);

  function updateField(field: keyof BuildingForm, value: string) {
    setForm((current) => ({ ...current, [field]: value }));
  }

  async function saveBuilding(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!building) return;

    setSaving(true);
    setError("");
    setMessage("");

    const area = form.roof_area_m2.trim();

    const { data, error: updateError } = await supabase
      .from("buildings")
      .update({
        building_ref: form.building_ref.trim(),
        name: form.name.trim(),
        currency: form.currency,
        address: {
          line1: form.line1.trim(),
          line2: form.line2.trim(),
          city: form.city.trim(),
          postal_code: form.postal_code.trim(),
          country: form.country.trim(),
        },
        roof_type: form.roof_type || null,
        roof_area_m2: area ? Number(area) : null,
        roof_details: {
          material: form.material.trim(),
          details: form.details.trim(),
        },
        site_instructions: form.site_instructions.trim() || null,
        updated_at: new Date().toISOString(),
      })
      .eq("id", building.id)
      .eq("company_id", building.company_id)
      .select(
        "id,company_id,currency,building_ref,name,address,roof_type,roof_area_m2,roof_details,site_instructions"
      )
      .single();

    if (updateError) {
      setError(
        updateError.code === "23505"
          ? "That building reference is already being used by your company."
          : updateError.message
      );
      setSaving(false);
      return;
    }

    setBuilding(data as Building);
    setMessage("Building profile successfully updated.");
    setSaving(false);
  }

  const openJobs = jobs.filter(
    (job) =>
      !["completed", "invoiced", "cancelled"].includes(job.status)
  );

  function getAssignedEmployees(jobId: string) {
    const assignedUserIds = jobAssignments
      .filter((assignment) => assignment.job_id === jobId)
      .map((assignment) => assignment.user_id);

    return employees.filter((employee) =>
      assignedUserIds.includes(employee.user_id)
    );
  }

  function formatDate(date: string | null) {
    if (!date) return "Not scheduled";

    return new Date(`${date}T00:00:00`).toLocaleDateString();
  }

  if (loading) {
    return <main style={styles.loading}>Loading building profile...</main>;
  }

  return (
    <div style={styles.app}>
      <Sidebar />

      <main style={styles.main}>
        <header style={styles.topbar}>
          <div>
            <div style={styles.breadcrumb}>
              Workspace /{" "}
              <Link href="/buildings" style={styles.breadcrumbLink}>
                Buildings
              </Link>{" "}
              / Profile
            </div>
            <div style={styles.topCompany}>{companyName}</div>
          </div>
          <span style={styles.status}>● Workspace active</span>
        </header>

        <div style={styles.content}>
          <Link href="/buildings" style={styles.backToList}>
            ← Back to buildings
          </Link>

          {error && <div style={styles.error}>{error}</div>}

          {building && (
            <>
              <div style={styles.headingRow}>
                <div>
                  <div style={styles.eyebrow}>BUILDING PROFILE</div>
                  <h1 style={styles.heading}>{building.name}</h1>
                  <p style={styles.subheading}>
                    Reference: {building.building_ref}
                  </p>
                </div>
                <span style={styles.referenceBadge}>
                  {building.building_ref}
                </span>
              </div>

              {message && <div style={styles.success}>{message}</div>}

              {/* BUILDING INFORMATION */}
              <section style={styles.panel}>
                <button
                  type="button"
                  style={styles.sectionToggle}
                  onClick={() =>
                    setInformationExpanded((current) => !current)
                  }
                  aria-expanded={informationExpanded}
                >
                  <div style={styles.sectionToggleText}>
                    <h2 style={styles.panelTitle}>
                      Building Information
                    </h2>
                    <p style={styles.panelSubtitle}>
                      {[
                        building.address?.line1,
                        building.address?.city,
                        building.address?.postal_code,
                      ]
                        .filter(Boolean)
                        .join(", ") || "No address entered"}
                    </p>
                  </div>
                  <span style={styles.toggleIcon}>
                    {informationExpanded ? "−" : "+"}
                  </span>
                </button>

                {informationExpanded && (
                  <div style={styles.expandedContent}>
                    <p style={styles.panelSubtitle}>
                      View and update this building's permanent property record.
                    </p>

                    <form onSubmit={saveBuilding}>
                      <h3 style={styles.sectionTitle}>
                        Basic information
                      </h3>

                      <div style={styles.formGrid}>
                        <div>
                          <label style={styles.label}>
                            Building reference *
                          </label>
                          <input
                            required
                            value={form.building_ref}
                            onChange={(e) =>
                              updateField("building_ref", e.target.value)
                            }
                            style={styles.input}
                          />
                        </div>
                        <div>
                          <label style={styles.label}>
                            Building name *
                          </label>
                          <input
                            required
                            value={form.name}
                            onChange={(e) =>
                              updateField("name", e.target.value)
                            }
                            style={styles.input}
                          />
                        </div>
                      </div>

                      <div style={styles.currencyField}>
                        <label style={styles.label}>
                          Building currency *
                        </label>
                        <select
                          required
                          value={form.currency}
                          onChange={(e) =>
                            updateField("currency", e.target.value)
                          }
                          style={styles.input}
                        >
                          <option value="USD">USD ($) - US Dollar</option>
                          <option value="EUR">EUR (€) - Euro</option>
                          <option value="GBP">GBP (£) - British Pound</option>
                        </select>
                      </div>

                      <h3 style={styles.sectionTitle}>
                        Building address
                      </h3>

                      <div style={styles.formGrid}>
                        <div style={styles.fullWidth}>
                          <label style={styles.label}>
                            Street address *
                          </label>
                          <input
                            required
                            value={form.line1}
                            onChange={(e) =>
                              updateField("line1", e.target.value)
                            }
                            style={styles.input}
                          />
                        </div>
                        <div style={styles.fullWidth}>
                          <label style={styles.label}>
                            Address line 2
                          </label>
                          <input
                            value={form.line2}
                            onChange={(e) =>
                              updateField("line2", e.target.value)
                            }
                            style={styles.input}
                          />
                        </div>
                        <div>
                          <label style={styles.label}>City *</label>
                          <input
                            required
                            value={form.city}
                            onChange={(e) =>
                              updateField("city", e.target.value)
                            }
                            style={styles.input}
                          />
                        </div>
                        <div>
                          <label style={styles.label}>
                            Postal code *
                          </label>
                          <input
                            required
                            value={form.postal_code}
                            onChange={(e) =>
                              updateField("postal_code", e.target.value)
                            }
                            style={styles.input}
                          />
                        </div>
                        <div style={styles.fullWidth}>
                          <label style={styles.label}>Country *</label>
                          <input
                            required
                            value={form.country}
                            onChange={(e) =>
                              updateField("country", e.target.value)
                            }
                            style={styles.input}
                          />
                        </div>
                      </div>

                      <h3 style={styles.sectionTitle}>
                        Roof information
                      </h3>

                      <div style={styles.formGrid}>
                        <div>
                          <label style={styles.label}>Roof type</label>
                          <select
                            value={form.roof_type}
                            onChange={(e) =>
                              updateField("roof_type", e.target.value)
                            }
                            style={styles.input}
                          >
                            <option value="">Select roof type</option>
                            <option value="Flat">Flat</option>
                            <option value="Pitched">Pitched</option>
                            <option value="Low Slope">Low slope</option>
                            <option value="Metal">Metal</option>
                            <option value="Other">Other</option>
                          </select>
                        </div>
                        <div>
                          <label style={styles.label}>
                            Roof area (m²)
                          </label>
                          <input
                            type="number"
                            min="0"
                            step="0.01"
                            value={form.roof_area_m2}
                            onChange={(e) =>
                              updateField("roof_area_m2", e.target.value)
                            }
                            style={styles.input}
                          />
                        </div>
                        <div style={styles.fullWidth}>
                          <label style={styles.label}>
                            Roof material
                          </label>
                          <input
                            value={form.material}
                            onChange={(e) =>
                              updateField("material", e.target.value)
                            }
                            style={styles.input}
                          />
                        </div>
                        <div style={styles.fullWidth}>
                          <label style={styles.label}>
                            Additional roof details
                          </label>
                          <textarea
                            value={form.details}
                            onChange={(e) =>
                              updateField("details", e.target.value)
                            }
                            style={styles.textarea}
                          />
                        </div>
                      </div>

                      <h3 style={styles.sectionTitle}>
                        Site instructions
                      </h3>
                      <label style={styles.label}>
                        Access and safety information
                      </label>
                      <textarea
                        value={form.site_instructions}
                        onChange={(e) =>
                          updateField("site_instructions", e.target.value)
                        }
                        style={styles.textarea}
                      />

                      <div style={styles.formActions}>
                        <button
                          type="button"
                          style={styles.cancelButton}
                          onClick={() => {
                            if (!building) return;
                            setForm({
                              building_ref: building.building_ref ?? "",
                              name: building.name ?? "",
                              currency: building.currency ?? "USD",
                              line1: building.address?.line1 ?? "",
                              line2: building.address?.line2 ?? "",
                              city: building.address?.city ?? "",
                              postal_code: building.address?.postal_code ?? "",
                              country: building.address?.country ?? "",
                              roof_type: building.roof_type ?? "",
                              roof_area_m2:
                                building.roof_area_m2 != null
                                  ? String(building.roof_area_m2)
                                  : "",
                              material:
                                building.roof_details?.material ?? "",
                              details:
                                building.roof_details?.details ?? "",
                              site_instructions:
                                building.site_instructions ?? "",
                            });
                          }}
                        >
                          Reset changes
                        </button>
                        <button
                          type="submit"
                          disabled={saving}
                          style={styles.primaryButton}
                        >
                          {saving ? "Saving..." : "Save changes"}
                        </button>
                      </div>
                    </form>
                  </div>
                )}
              </section>
{/* JOB SITE GEOFENCE */}
<BuildingGeofenceEditor
  companyId={building.company_id}
  buildingId={building.id}
  role={role}
/>
              {/* BUILDING HISTORY */}
              <section style={styles.panel}>
                <div style={styles.panelHeading}>
                  <div>
                    <h2 style={styles.panelTitle}>Building History</h2>
                    <p style={styles.panelSubtitle}>
                      A record of work and activity carried out at this property.
                    </p>
                  </div>
                  <span style={styles.plannedBadge}>Planned</span>
                </div>

                <div style={styles.historyPlaceholder}>
                  <div style={styles.historyIcon}>⌖</div>
                  <h3 style={styles.placeholderTitle}>
                    Roof activity and work history
                  </h3>
                  <p style={styles.placeholderText}>
                    This section is reserved for geofenced work records,
                    including where employees worked on the roof, GPS
                    check-ins, time records, inspections, and activity history.
                  </p>
                  <p style={styles.placeholderNote}>
                    No GPS or work-history records are being displayed yet.
                    This will connect to the time-tracking and geofencing
                    modules when they are developed.
                  </p>
                </div>
              </section>

              {/* CURRENT OPEN JOBS */}
              <section style={styles.panel}>
                <div style={styles.panelHeading}>
                  <div>
                    <h2 style={styles.panelTitle}>Current Open Jobs</h2>
                    <p style={styles.panelSubtitle}>
                      Jobs currently connected to this building.
                    </p>
                  </div>
                  <span style={styles.countBadge}>
                    {openJobs.length} open
                  </span>
                </div>

                {jobsLoading ? (
                  <p style={styles.loadingText}>Loading building jobs...</p>
                ) : openJobs.length === 0 ? (
                  <div style={styles.emptyJobs}>
                    <div style={styles.emptyJobsIcon}>▤</div>
                    <h3 style={styles.placeholderTitle}>
                      No open jobs
                    </h3>
                    <p style={styles.placeholderText}>
                      There are currently no open jobs associated with this
                      building.
                    </p>
                    <Link href="/jobs" style={styles.jobsLink}>
                      Go to Jobs Directory →
                    </Link>
                  </div>
                ) : (
                  <div style={styles.jobList}>
                    {openJobs.map((job) => {
                      const assignedEmployees =
                        getAssignedEmployees(job.id);

                      return (
                        <Link
                          key={job.id}
                          href={`/jobs/${job.id}`}
                          style={styles.jobCard}
                        >
                          <div style={styles.jobIcon}>▤</div>

                          <div style={styles.jobInfo}>
                            <div style={styles.jobTitle}>
                              {job.title}
                            </div>
                            <div style={styles.jobNumber}>
                              {job.job_number}
                            </div>
                            {job.description && (
                              <p style={styles.jobDescription}>
                                {job.description}
                              </p>
                            )}

                            <div style={styles.jobTeam}>
                              <strong>Assigned:</strong>{" "}
                              {assignedEmployees.length > 0
                                ? assignedEmployees
                                    .map(
                                      (employee) =>
                                        employee.profiles?.full_name?.trim() ||
                                        "Unnamed employee"
                                    )
                                    .join(", ")
                                : "No employees assigned"}
                            </div>
                          </div>

                          <div style={styles.jobMeta}>
                            <span
                              style={{
                                ...styles.jobStatus,
                                ...(job.status === "in_progress"
                                  ? styles.jobInProgress
                                  : job.status === "on_hold"
                                    ? styles.jobOnHold
                                    : job.status === "scheduled"
                                      ? styles.jobScheduled
                                      : styles.jobDefault),
                              }}
                            >
                              {statusLabels[job.status] ?? job.status}
                            </span>
                            <span style={styles.jobDate}>
                              Start: {formatDate(job.scheduled_start)}
                            </span>
                            <span style={styles.jobDate}>
                              End: {formatDate(job.scheduled_end)}
                            </span>
                          </div>
                        </Link>
                      );
                    })}
                  </div>
                )}

                <div style={styles.jobsFooter}>
                  <Link href="/jobs" style={styles.jobsLink}>
                    View Jobs Directory →
                  </Link>
                </div>
              </section>
            </>
          )}

          <footer style={styles.footer}>
            ROOFCORE CRM · ROOFING OPERATIONS MANAGEMENT
          </footer>
        </div>
      </main>
    </div>
  );
}

const styles: Record<string, CSSProperties> = {
  app: {
    minHeight: "100vh",
    display: "flex",
    background: "#f4f6f9",
    color: "#182b40",
    fontFamily: "Inter, system-ui, sans-serif",
  },
  loading: { padding: 40, fontFamily: "system-ui" },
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
  breadcrumbLink: { color: "#23845d", textDecoration: "none" },
  topCompany: { fontSize: 13, fontWeight: 700, marginTop: 4 },
  status: {
    fontSize: 11,
    color: "#18794e",
    background: "#eaf6ef",
    padding: "8px 11px",
    borderRadius: 20,
    whiteSpace: "nowrap",
  },
  content: {
    maxWidth: 1150,
    margin: "0 auto",
    padding: "30px 35px 20px",
  },
  backToList: {
    display: "inline-block",
    color: "#23845d",
    fontSize: 12,
    textDecoration: "none",
    marginBottom: 22,
  },
  headingRow: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    gap: 15,
    marginBottom: 25,
  },
  eyebrow: {
    fontSize: 10,
    color: "#23845d",
    fontWeight: 800,
    letterSpacing: 1.7,
  },
  heading: { fontSize: 28, margin: "7px 0", letterSpacing: -0.8 },
  subheading: { fontSize: 13, color: "#788797", margin: 0 },
  referenceBadge: {
    background: "#eaf5ef",
    color: "#176b4d",
    padding: "9px 13px",
    borderRadius: 7,
    fontSize: 12,
    fontWeight: 700,
  },
  panel: {
    background: "#fff",
    border: "1px solid #e3e8ee",
    borderRadius: 12,
    padding: 22,
    marginBottom: 18,
  },
  panelHeading: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    gap: 12,
  },
  panelTitle: { fontSize: 15, fontWeight: 750, margin: 0 },
  panelSubtitle: { fontSize: 11, color: "#8190a0", marginTop: 5 },
  sectionToggle: {
    width: "100%",
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    gap: 15,
    padding: 0,
    border: 0,
    background: "transparent",
    color: "inherit",
    textAlign: "left",
    cursor: "pointer",
  },
  sectionToggleText: { minWidth: 0 },
  toggleIcon: {
    width: 30,
    height: 30,
    borderRadius: 7,
    background: "#eaf5ef",
    color: "#176b4d",
    display: "grid",
    placeItems: "center",
    fontSize: 21,
    flexShrink: 0,
  },
  expandedContent: { marginTop: 16 },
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
  currencyField: { marginTop: 15, maxWidth: 400 },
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
  formActions: {
    display: "flex",
    justifyContent: "flex-end",
    gap: 10,
    marginTop: 22,
    alignItems: "center",
  },
  cancelButton: {
    background: "#fff",
    color: "#536477",
    padding: "10px 15px",
    border: "1px solid #dce3e9",
    borderRadius: 7,
    cursor: "pointer",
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
  plannedBadge: {
    background: "#f0f1f3",
    color: "#647080",
    padding: "6px 10px",
    borderRadius: 20,
    fontSize: 10,
    fontWeight: 700,
  },
  countBadge: {
    background: "#eaf5ef",
    color: "#176b4d",
    padding: "6px 10px",
    borderRadius: 20,
    fontSize: 10,
    fontWeight: 700,
  },
  historyPlaceholder: {
    marginTop: 18,
    padding: "30px 20px",
    background: "#f7f9fb",
    border: "1px dashed #d5dee6",
    borderRadius: 9,
    textAlign: "center",
  },
  historyIcon: {
    width: 46,
    height: 46,
    margin: "0 auto 12px",
    borderRadius: 12,
    background: "#eaf5ef",
    color: "#23845d",
    display: "grid",
    placeItems: "center",
    fontSize: 25,
  },
  placeholderTitle: {
    fontSize: 13,
    margin: "0 0 8px",
    color: "#34485c",
  },
  placeholderText: {
    fontSize: 11,
    color: "#788797",
    lineHeight: 1.7,
    maxWidth: 620,
    margin: "0 auto",
  },
  placeholderNote: {
    fontSize: 10,
    color: "#9aa6b2",
    lineHeight: 1.6,
    maxWidth: 620,
    margin: "12px auto 0",
  },
  loadingText: {
    padding: "22px 0",
    fontSize: 12,
    color: "#8190a0",
  },
  emptyJobs: {
    textAlign: "center",
    padding: "32px 15px",
  },
  emptyJobsIcon: {
    fontSize: 27,
    color: "#23845d",
    marginBottom: 10,
  },
  jobList: { display: "grid", marginTop: 15 },
  jobCard: {
    display: "flex",
    alignItems: "center",
    gap: 14,
    padding: "17px 8px",
    borderBottom: "1px solid #edf0f3",
    textDecoration: "none",
    color: "inherit",
  },
  jobIcon: {
    width: 40,
    height: 40,
    flexShrink: 0,
    borderRadius: 9,
    background: "#eaf2ff",
    color: "#245ea8",
    display: "grid",
    placeItems: "center",
    fontSize: 19,
  },
  jobInfo: { flex: 1, minWidth: 0 },
  jobTitle: { fontSize: 13, fontWeight: 700 },
  jobNumber: { fontSize: 10, color: "#23845d", marginTop: 3 },
  jobDescription: {
    fontSize: 10,
    color: "#8190a0",
    margin: "6px 0 0",
    lineHeight: 1.5,
  },
  jobTeam: {
    fontSize: 10,
    color: "#647080",
    marginTop: 8,
    lineHeight: 1.5,
  },
  jobMeta: {
    minWidth: 125,
    display: "flex",
    flexDirection: "column",
    alignItems: "flex-end",
    gap: 6,
  },
  jobStatus: {
    display: "inline-block",
    padding: "5px 9px",
    borderRadius: 20,
    fontSize: 10,
    fontWeight: 700,
  },
  jobInProgress: { background: "#eaf6ef", color: "#18794e" },
  jobOnHold: { background: "#fff4e5", color: "#a15c00" },
  jobScheduled: { background: "#eaf2ff", color: "#245ea8" },
  jobDefault: { background: "#f0f1f3", color: "#647080" },
  jobDate: { fontSize: 9, color: "#8190a0" },
  jobsFooter: {
    display: "flex",
    justifyContent: "flex-end",
    marginTop: 16,
  },
  jobsLink: {
    color: "#176b4d",
    textDecoration: "none",
    fontSize: 11,
    fontWeight: 700,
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
};
