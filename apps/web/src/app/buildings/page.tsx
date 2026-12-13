
"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import Link from "next/link";
import { createClient } from "../../lib/supabase";
import Sidebar from "../../components/Sidebar";

type Membership = {
  id: string;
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
  status: string;
  created_at: string;
  updated_at: string;
};

type BuildingAssignment = {
  id: string;
  building_id: string;
  membership_id: string;
  assignment_role: string;
  start_date: string | null;
  end_date: string | null;
};

const emptyForm = {
  currency: "USD",
  building_ref: "",
  name: "",
  address_line_1: "",
  address_line_2: "",
  city: "",
  postal_code: "",
  country: "",
  roof_type: "",
  roof_area_m2: "",
  roof_material: "",
  roof_details: "",
  site_instructions: "",
};

const statusLabels: Record<string, string> = {
  prospect: "Prospect",
  active: "Active",
  on_hold: "On Hold",
  completed: "Completed",
  closed: "Closed",
};

const roleLabels: Record<string, string> = {
  supervisor: "Supervisor",
  assistant_supervisor: "Assistant Supervisor",
  project_manager: "Project Manager",
  sales_representative: "Sales Representative",
  worker: "Worker",
  technician: "Technician",
  other: "Other",
};

function getAgeDays(date: string) {
  return Math.max(
    0,
    Math.floor(
      (Date.now() - new Date(date).getTime()) / (1000 * 60 * 60 * 24)
    )
  );
}

function getEmployeeName(membership: Membership) {
  return (
    membership.profiles?.full_name?.trim() ||
    `Employee ${membership.id.slice(0, 8)}`
  );
}

export default function BuildingsPage() {
  const supabase = useMemo(() => createClient(), []);

  const [memberships, setMemberships] = useState<Membership[]>([]);
  const [companyId, setCompanyId] = useState("");
  const [buildings, setBuildings] = useState<Building[]>([]);
  const [assignments, setAssignments] = useState<BuildingAssignment[]>([]);
  const [form, setForm] = useState(emptyForm);

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [ageFilter, setAgeFilter] = useState("all");
  const [assignedFilter, setAssignedFilter] = useState("all");
  const [touchedFilter, setTouchedFilter] = useState("all");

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
        .select(
          "id,company_id,user_id,role,profiles(full_name),companies(name,slug)"
        )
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
    async function loadBuildings() {
      if (!companyId) return;

      setLoading(true);
      setError("");

      const [buildingResult, assignmentResult] = await Promise.all([
        supabase
          .from("buildings")
          .select(
            "id,company_id,currency,building_ref,name,address,roof_type,roof_area_m2,roof_details,site_instructions,status,created_at,updated_at"
          )
          .eq("company_id", companyId)
          .order("name", { ascending: true }),

        supabase
          .from("building_assignments")
          .select(
            "id,building_id,membership_id,assignment_role,start_date,end_date"
          )
          .eq("company_id", companyId),
      ]);

      if (buildingResult.error) {
        setError(buildingResult.error.message);
        setBuildings([]);
      } else {
        setBuildings((buildingResult.data ?? []) as Building[]);
      }

      if (assignmentResult.error) {
        setError(
          (current) =>
            current ||
            `Could not load Building Team assignments: ${assignmentResult.error.message}`
        );
        setAssignments([]);
      } else {
        setAssignments(
          (assignmentResult.data ?? []) as BuildingAssignment[]
        );
      }

      setLoading(false);
    }

    void loadBuildings();
  }, [companyId, supabase]);

  async function addBuilding(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!companyId) {
      setError("No active company was selected.");
      return;
    }

    setSaving(true);
    setError("");
    setMessage("");

    const address = {
      line1: form.address_line_1.trim(),
      line2: form.address_line_2.trim(),
      city: form.city.trim(),
      postal_code: form.postal_code.trim(),
      country: form.country.trim(),
    };

    const roofDetails = {
      material: form.roof_material.trim(),
      details: form.roof_details.trim(),
    };

    const area = form.roof_area_m2.trim();

    const { error: insertError } = await supabase
      .from("buildings")
      .insert({
        company_id: companyId,
        currency: form.currency,
        building_ref: form.building_ref.trim(),
        name: form.name.trim(),
        address,
        roof_type: form.roof_type || null,
        roof_area_m2: area ? Number(area) : null,
        roof_details: roofDetails,
        site_instructions: form.site_instructions.trim() || null,
      });

    if (insertError) {
      if (insertError.code === "23505") {
        setError(
          "That building reference is already being used by your company. Please choose another."
        );
      } else {
        setError(insertError.message);
      }

      setSaving(false);
      return;
    }

    setForm(emptyForm);
    setShowForm(false);
    setMessage("Building successfully added.");

    const { data, error: refreshError } = await supabase
      .from("buildings")
      .select(
        "id,company_id,currency,building_ref,name,address,roof_type,roof_area_m2,roof_details,site_instructions,status,created_at,updated_at"
      )
      .eq("company_id", companyId)
      .order("name", { ascending: true });

    if (refreshError) {
      setError(refreshError.message);
    } else {
      setBuildings((data ?? []) as Building[]);
    }

    setSaving(false);
  }

  function updateField(field: keyof typeof emptyForm, value: string) {
    setForm((current) => ({ ...current, [field]: value }));
  }

  function getBuildingAssignments(buildingId: string) {
    return assignments.filter(
      (assignment) => assignment.building_id === buildingId
    );
  }

  function getAssignedEmployees(buildingId: string) {
    return getBuildingAssignments(buildingId)
      .map((assignment) => {
        const membership = memberships.find(
          (item) => item.id === assignment.membership_id
        );

        if (!membership) return null;

        return {
          id: assignment.id,
          name: getEmployeeName(membership),
          role: assignment.assignment_role,
        };
      })
      .filter(
        (
          employee
        ): employee is {
          id: string;
          name: string;
          role: string;
        } => employee !== null
      );
  }

  const filteredBuildings = buildings.filter((building) => {
    const address = building.address ?? {};

    const searchable = [
      building.name,
      building.building_ref,
      address.line1,
      address.city,
      address.postal_code,
      building.roof_type,
      ...getAssignedEmployees(building.id).map((employee) => employee.name),
    ]
      .join(" ")
      .toLowerCase();

    if (!searchable.includes(search.toLowerCase())) {
      return false;
    }

    if (
      statusFilter !== "all" &&
      building.status !== statusFilter
    ) {
      return false;
    }

    const ageDays = getAgeDays(building.created_at);

    if (ageFilter === "30" && ageDays > 30) return false;
    if (ageFilter === "30-90" && (ageDays <= 30 || ageDays > 90)) {
      return false;
    }
    if (ageFilter === "90-180" && (ageDays <= 90 || ageDays > 180)) {
      return false;
    }
    if (ageFilter === "180-365" && (ageDays <= 180 || ageDays > 365)) {
      return false;
    }
    if (ageFilter === "365+" && ageDays <= 365) return false;

    if (
      assignedFilter !== "all" &&
      !getBuildingAssignments(building.id).some(
        (assignment) => assignment.membership_id === assignedFilter
      )
    ) {
      return false;
    }

    const touchedDays = getAgeDays(building.updated_at);

    if (touchedFilter === "7" && touchedDays > 7) return false;
    if (touchedFilter === "30" && touchedDays > 30) return false;
    if (touchedFilter === "90" && touchedDays > 90) return false;
    if (touchedFilter === "365" && touchedDays > 365) return false;

    return true;
  });

  const hasActiveFilters =
    statusFilter !== "all" ||
    ageFilter !== "all" ||
    assignedFilter !== "all" ||
    touchedFilter !== "all" ||
    search.trim() !== "";

  function clearFilters() {
    setSearch("");
    setStatusFilter("all");
    setAgeFilter("all");
    setAssignedFilter("all");
    setTouchedFilter("all");
  }

  return (
    <div style={styles.app}>
      <Sidebar />

      <main style={styles.main}>
        <header style={styles.topbar}>
          <div>
            <div style={styles.breadcrumb}>Workspace / Buildings</div>
            <div style={styles.topCompany}>{companyName}</div>
          </div>
          <span style={styles.status}>● Workspace active</span>
        </header>

        <div style={styles.content}>
          <div style={styles.headingRow}>
            <div>
              <div style={styles.eyebrow}>PROPERTY MANAGEMENT</div>
              <h1 style={styles.heading}>Buildings</h1>
              <p style={styles.subheading}>
                Manage your company's buildings and roof information.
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
              {showForm ? "Cancel" : "+ Add Building"}
            </button>
          </div>

          {memberships.length > 1 && (
            <div style={styles.panel}>
              <label style={styles.label}>Company workspace</label>
              <select
                value={companyId}
                onChange={(event) => setCompanyId(event.target.value)}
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
              <h2 style={styles.panelTitle}>Add a new building</h2>
              <p style={styles.panelSubtitle}>
                Enter the building's basic information and roof details.
              </p>

              <form onSubmit={addBuilding}>
                <div style={styles.formGrid}>
                  <div>
                    <label style={styles.label}>Building reference *</label>
                    <input
                      required
                      value={form.building_ref}
                      onChange={(e) =>
                        updateField("building_ref", e.target.value)
                      }
                      placeholder="e.g. BLD-001"
                      style={styles.input}
                    />
                  </div>
                  <div>
                    <label style={styles.label}>Building name *</label>
                    <input
                      required
                      value={form.name}
                      onChange={(e) => updateField("name", e.target.value)}
                      placeholder="e.g. Main Warehouse"
                      style={styles.input}
                    />
                  </div>
                </div>

                <div style={styles.currencyField}>
                  <label style={styles.label}>Building currency *</label>
                  <select
                    required
                    value={form.currency}
                    onChange={(e) => updateField("currency", e.target.value)}
                    style={styles.input}
                  >
                    <option value="USD">USD ($) - US Dollar</option>
                    <option value="EUR">EUR (€) - Euro</option>
                    <option value="GBP">GBP (£) - British Pound</option>
                  </select>
                </div>

                <h3 style={styles.sectionTitle}>Building address</h3>
                <div style={styles.formGrid}>
                  <div style={styles.fullWidth}>
                    <label style={styles.label}>Street address *</label>
                    <input
                      required
                      value={form.address_line_1}
                      onChange={(e) =>
                        updateField("address_line_1", e.target.value)
                      }
                      placeholder="Street and house number"
                      style={styles.input}
                    />
                  </div>
                  <div style={styles.fullWidth}>
                    <label style={styles.label}>Address line 2</label>
                    <input
                      value={form.address_line_2}
                      onChange={(e) =>
                        updateField("address_line_2", e.target.value)
                      }
                      placeholder="Building, unit or additional address"
                      style={styles.input}
                    />
                  </div>
                  <div>
                    <label style={styles.label}>City *</label>
                    <input
                      required
                      value={form.city}
                      onChange={(e) => updateField("city", e.target.value)}
                      style={styles.input}
                    />
                  </div>
                  <div>
                    <label style={styles.label}>Postal code *</label>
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
                      onChange={(e) => updateField("country", e.target.value)}
                      placeholder="e.g. Netherlands"
                      style={styles.input}
                    />
                  </div>
                </div>

                <h3 style={styles.sectionTitle}>Roof information</h3>
                <div style={styles.formGrid}>
                  <div>
                    <label style={styles.label}>Roof type</label>
                    <select
                      value={form.roof_type}
                      onChange={(e) => updateField("roof_type", e.target.value)}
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
                    <label style={styles.label}>Roof area (m²)</label>
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      value={form.roof_area_m2}
                      onChange={(e) =>
                        updateField("roof_area_m2", e.target.value)
                      }
                      placeholder="e.g. 1250"
                      style={styles.input}
                    />
                  </div>
                  <div style={styles.fullWidth}>
                    <label style={styles.label}>Roof material</label>
                    <input
                      value={form.roof_material}
                      onChange={(e) =>
                        updateField("roof_material", e.target.value)
                      }
                      placeholder="e.g. EPDM, PVC, tiles, bitumen"
                      style={styles.input}
                    />
                  </div>
                  <div style={styles.fullWidth}>
                    <label style={styles.label}>
                      Additional roof details
                    </label>
                    <textarea
                      value={form.roof_details}
                      onChange={(e) =>
                        updateField("roof_details", e.target.value)
                      }
                      placeholder="Describe the roof construction, condition or other details..."
                      style={styles.textarea}
                    />
                  </div>
                </div>

                <h3 style={styles.sectionTitle}>Site instructions</h3>
                <label style={styles.label}>
                  Access and safety information
                </label>
                <textarea
                  value={form.site_instructions}
                  onChange={(e) =>
                    updateField("site_instructions", e.target.value)
                  }
                  placeholder="Access codes, parking, safety requirements, contact instructions..."
                  style={styles.textarea}
                />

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
                    {saving ? "Saving..." : "Save Building"}
                  </button>
                </div>
              </form>
            </section>
          )}

          <section style={styles.panel}>
            <div style={styles.listHeader}>
              <div>
                <h2 style={styles.panelTitle}>Building directory</h2>
                <p style={styles.panelSubtitle}>
                  Showing {filteredBuildings.length} of {buildings.length}{" "}
                  building{buildings.length === 1 ? "" : "s"} in this workspace
                </p>
              </div>

              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search buildings or employees..."
                style={styles.search}
              />
            </div>

            <div style={styles.filterGrid}>
              <div>
                <label style={styles.label}>Status</label>
                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                  style={styles.input}
                >
                  <option value="all">All statuses</option>
                  <option value="prospect">Prospect</option>
                  <option value="active">Active</option>
                  <option value="on_hold">On Hold</option>
                  <option value="completed">Completed</option>
                  <option value="closed">Closed</option>
                </select>
              </div>

              <div>
                <label style={styles.label}>Building age</label>
                <select
                  value={ageFilter}
                  onChange={(e) => setAgeFilter(e.target.value)}
                  style={styles.input}
                >
                  <option value="all">Any age</option>
                  <option value="30">Less than 30 days</option>
                  <option value="30-90">30–90 days</option>
                  <option value="90-180">3–6 months</option>
                  <option value="180-365">6–12 months</option>
                  <option value="365+">Over 1 year</option>
                </select>
              </div>

              <div>
                <label style={styles.label}>Assigned to</label>
                <select
                  value={assignedFilter}
                  onChange={(e) => setAssignedFilter(e.target.value)}
                  style={styles.input}
                >
                  <option value="all">Anyone / everyone</option>
                  {memberships.map((membership) => (
                    <option key={membership.id} value={membership.id}>
                      {getEmployeeName(membership)}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label style={styles.label}>Last touched</label>
                <select
                  value={touchedFilter}
                  onChange={(e) => setTouchedFilter(e.target.value)}
                  style={styles.input}
                >
                  <option value="all">Any time</option>
                  <option value="7">Within 7 days</option>
                  <option value="30">Within 30 days</option>
                  <option value="90">Within 90 days</option>
                  <option value="365">Within 1 year</option>
                </select>
              </div>
            </div>

            {hasActiveFilters && (
              <div style={styles.filterActions}>
                <span style={styles.filterNote}>Filters are active</span>
                <button
                  type="button"
                  onClick={clearFilters}
                  style={styles.clearButton}
                >
                  Clear filters
                </button>
              </div>
            )}

            {loading ? (
              <p style={styles.panelSubtitle}>Loading buildings...</p>
            ) : filteredBuildings.length === 0 ? (
              <div style={styles.empty}>
                <div style={styles.emptyIcon}>▦</div>
                <h3>
                  {buildings.length === 0
                    ? "No buildings yet"
                    : "No matching buildings"}
                </h3>
                <p>
                  {buildings.length === 0
                    ? "Add your first building to start creating your company property directory."
                    : "Try changing your search or filters."}
                </p>
                {buildings.length === 0 ? (
                  <button
                    style={styles.primaryButton}
                    onClick={() => setShowForm(true)}
                  >
                    + Add your first building
                  </button>
                ) : (
                  <button
                    style={styles.cancelButton}
                    onClick={clearFilters}
                  >
                    Clear filters
                  </button>
                )}
              </div>
            ) : (
              <div style={styles.buildingList}>
                {filteredBuildings.map((building) => {
                  const address = building.address ?? {};
                  const team = getAssignedEmployees(building.id);

                  return (
                    <Link
                      key={building.id}
                      href={`/buildings/${building.id}`}
                      style={styles.buildingCard}
                    >
                      <div style={styles.buildingIcon}>▦</div>

                      <div style={styles.buildingInfo}>
                        <div style={styles.buildingName}>
                          {building.name}
                        </div>
                        <div style={styles.buildingRef}>
                          {building.building_ref}
                        </div>
                        <div style={styles.address}>
                          {[
                            address.line1,
                            address.city,
                            address.postal_code,
                            address.country,
                          ]
                            .filter(Boolean)
                            .join(", ") || "No address entered"}
                        </div>

                        <div style={styles.teamSection}>
                          <span style={styles.teamLabel}>Building Team:</span>
                          {team.length > 0 ? (
                            <div style={styles.teamList}>
                              {team.map((employee) => (
                                <span
                                  key={employee.id}
                                  style={styles.teamMember}
                                >
                                  {employee.name}
                                  <span style={styles.teamRole}>
                                    {roleLabels[employee.role] ??
                                      employee.role}
                                  </span>
                                </span>
                              ))}
                            </div>
                          ) : (
                            <span style={styles.noTeam}>
                              No team assigned
                            </span>
                          )}
                        </div>
                      </div>

                      <div style={styles.roofInfo}>
                        <span
                          style={{
                            ...styles.statusBadge,
                            ...(building.status === "active"
                              ? styles.activeBadge
                              : building.status === "prospect"
                                ? styles.prospectBadge
                                : building.status === "completed"
                                  ? styles.completedBadge
                                  : building.status === "closed"
                                    ? styles.closedBadge
                                    : styles.holdBadge),
                          }}
                        >
                          {statusLabels[building.status] ??
                            building.status}
                        </span>
                        <div style={styles.roofType}>
                          {building.roof_type || "Roof type not specified"}
                        </div>
                        <div style={styles.area}>
                          {building.roof_area_m2 != null
                            ? `${building.roof_area_m2} m²`
                            : "Area not specified"}
                        </div>
                        <div style={styles.touched}>
                          Updated{" "}
                          {new Date(building.updated_at).toLocaleDateString()}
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
  search: {
    width: 280,
    maxWidth: "45%",
    padding: "10px 12px",
    border: "1px solid #dce3e9",
    borderRadius: 7,
    fontSize: 12,
  },
  filterGrid: {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fit, minmax(170px, 1fr))",
    gap: 14,
    padding: "18px 0",
    borderBottom: "1px solid #edf0f3",
  },
  filterActions: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    padding: "12px 0",
  },
  filterNote: { fontSize: 10, color: "#8190a0" },
  clearButton: {
    background: "transparent",
    border: 0,
    color: "#176b4d",
    cursor: "pointer",
    fontSize: 11,
    fontWeight: 700,
  },
  buildingList: { display: "grid" },
  buildingCard: {
    display: "flex",
    alignItems: "center",
    gap: 14,
    padding: "17px 12px",
    borderBottom: "1px solid #edf0f3",
    textDecoration: "none",
    color: "inherit",
    cursor: "pointer",
  },
  buildingIcon: {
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
  buildingInfo: { flex: 1, minWidth: 0 },
  buildingName: { fontSize: 13, fontWeight: 700 },
  buildingRef: { fontSize: 10, color: "#23845d", marginTop: 3 },
  address: { fontSize: 11, color: "#8190a0", marginTop: 5 },
  teamSection: {
    display: "flex",
    flexWrap: "wrap",
    alignItems: "center",
    gap: 6,
    marginTop: 10,
  },
  teamLabel: { fontSize: 10, fontWeight: 700, color: "#536477" },
  teamList: { display: "flex", flexWrap: "wrap", gap: 6 },
  teamMember: {
    display: "inline-flex",
    alignItems: "center",
    gap: 5,
    background: "#f0f5f2",
    borderRadius: 5,
    padding: "4px 7px",
    fontSize: 10,
    color: "#176b4d",
  },
  teamRole: { color: "#8190a0", fontSize: 9 },
  noTeam: { fontSize: 10, color: "#9aa6b2" },
  roofInfo: {
    textAlign: "right",
    fontSize: 11,
    color: "#536477",
    minWidth: 140,
  },
  statusBadge: {
    display: "inline-block",
    padding: "5px 9px",
    borderRadius: 20,
    fontSize: 10,
    fontWeight: 700,
    marginBottom: 7,
  },
  activeBadge: { background: "#eaf6ef", color: "#18794e" },
  prospectBadge: { background: "#eaf2ff", color: "#245ea8" },
  completedBadge: { background: "#e8f4f3", color: "#16756e" },
  closedBadge: { background: "#f0f1f3", color: "#647080" },
  holdBadge: { background: "#fff4e5", color: "#a15c00" },
  roofType: { color: "#536477" },
  area: { color: "#8190a0", marginTop: 5 },
  touched: { color: "#9aa6b2", marginTop: 6, fontSize: 10 },
  empty: { textAlign: "center", padding: "35px 10px", color: "#536477" },
  emptyIcon: { fontSize: 30, color: "#23845d" },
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
