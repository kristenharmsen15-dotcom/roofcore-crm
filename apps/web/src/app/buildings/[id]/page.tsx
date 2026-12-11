
"use client";

import { useEffect, useMemo, useState, type CSSProperties, type FormEvent } from "react";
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
  company_id: string;
  currency: string;
  building_ref: string;  name: string;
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

export default function BuildingProfilePage() {
  const params = useParams<{ id: string }>();
  const buildingId = params.id;
  const supabase = useMemo(() => createClient(), []);

  const [building, setBuilding] = useState<Building | null>(null);
  const [companyName, setCompanyName] = useState("Your company");
  const [role, setRole] = useState("Member");
  const [form, setForm] = useState<BuildingForm>(initialForm);
  const [loading, setLoading] = useState(true);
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
          .select("company_id,role,companies(name,slug)")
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

  if (loading) {
    return <main style={styles.loading}>Loading building profile...</main>;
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
          <Link href="/dashboard" style={styles.navItem}>⌂ Dashboard</Link>
          <Link href="/buildings" style={styles.navActive}>▦ Buildings</Link>
          <div style={styles.navItem}>▤ Jobs <span style={styles.soon}>Soon</span></div>
          <div style={styles.navItem}>♙ Employees <span style={styles.soon}>Soon</span></div>
          <div style={styles.navItem}>◷ Time Tracking <span style={styles.soon}>Soon</span></div>
          <div style={styles.navItem}>▧ Documents <span style={styles.soon}>Soon</span></div>
        </nav>

        <div style={styles.sidebarBottom}>
          <div style={styles.profile}>
            <div style={styles.avatar}>R</div>
            <div>
              <div style={styles.profileName}>{companyName}</div>
              <div style={styles.profileRole}>{role}</div>
            </div>
          </div>
          <Link href="/dashboard" style={styles.backLink}>← Back to dashboard</Link>
        </div>
      </aside>

      <main style={styles.main}>
        <header style={styles.topbar}>
          <div>
            <div style={styles.breadcrumb}>
              Workspace / <Link href="/buildings" style={styles.breadcrumbLink}>Buildings</Link> / Profile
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
                <span style={styles.referenceBadge}>{building.building_ref}</span>
              </div>

              {message && <div style={styles.success}>{message}</div>}

              <div style={styles.panel}>
                <div style={styles.panelHeader}>
                  <div>
                    <h2 style={styles.panelTitle}>Building information</h2>
                    <p style={styles.panelSubtitle}>
                      View and update this building's permanent property record.
                    </p>
                  </div>
                </div>

                <form onSubmit={saveBuilding}>
                  <h3 style={styles.sectionTitle}>Basic information</h3>

                  <div style={styles.formGrid}>
                    <div>
                      <label style={styles.label}>Building reference *</label>
                      <input
                        required
                        value={form.building_ref}
                        onChange={(e) => updateField("building_ref", e.target.value)}
                        style={styles.input}
                      />
                    </div>
                    <div>
                      <label style={styles.label}>Building name *</label>
                      <input
                        required
                        value={form.name}
                        onChange={(e) => updateField("name", e.target.value)}
                        style={styles.input}
                      />
                    </div>
                  </div>
<div>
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
                      <input required value={form.line1} onChange={(e) => updateField("line1", e.target.value)} style={styles.input} />
                    </div>
                    <div style={styles.fullWidth}>
                      <label style={styles.label}>Address line 2</label>
                      <input value={form.line2} onChange={(e) => updateField("line2", e.target.value)} style={styles.input} />
                    </div>
                    <div>
                      <label style={styles.label}>City *</label>
                      <input required value={form.city} onChange={(e) => updateField("city", e.target.value)} style={styles.input} />
                    </div>
                    <div>
                      <label style={styles.label}>Postal code *</label>
                      <input required value={form.postal_code} onChange={(e) => updateField("postal_code", e.target.value)} style={styles.input} />
                    </div>
                    <div style={styles.fullWidth}>
                      <label style={styles.label}>Country *</label>
                      <input required value={form.country} onChange={(e) => updateField("country", e.target.value)} style={styles.input} />
                    </div>
                  </div>

                  <h3 style={styles.sectionTitle}>Roof information</h3>

                  <div style={styles.formGrid}>
                    <div>
                      <label style={styles.label}>Roof type</label>
                      <select value={form.roof_type} onChange={(e) => updateField("roof_type", e.target.value)} style={styles.input}>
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
                      <input type="number" min="0" step="0.01" value={form.roof_area_m2} onChange={(e) => updateField("roof_area_m2", e.target.value)} style={styles.input} />
                    </div>
                    <div style={styles.fullWidth}>
                      <label style={styles.label}>Roof material</label>
                      <input value={form.material} onChange={(e) => updateField("material", e.target.value)} style={styles.input} />
                    </div>
                    <div style={styles.fullWidth}>
                      <label style={styles.label}>Additional roof details</label>
                      <textarea value={form.details} onChange={(e) => updateField("details", e.target.value)} style={styles.textarea} />
                    </div>
                  </div>

                  <h3 style={styles.sectionTitle}>Site instructions</h3>
                  <label style={styles.label}>Access and safety information</label>
                  <textarea value={form.site_instructions} onChange={(e) => updateField("site_instructions", e.target.value)} style={styles.textarea} />

                  <div style={styles.formActions}>
                    <Link href="/buildings" style={styles.cancelButton}>Cancel</Link>
                    <button type="submit" disabled={saving} style={styles.primaryButton}>
                      {saving ? "Saving..." : "Save changes"}
                    </button>
                  </div>
                </form>
              </div>

              <div style={styles.panel}>
                <h2 style={styles.panelTitle}>Building activity</h2>
                <p style={styles.panelSubtitle}>
                  Jobs, inspections, maintenance records, documents and photos will be connected to this building as those modules are developed.
                </p>
                <div style={styles.comingSoon}>Additional building modules are planned for a future development milestone.</div>
              </div>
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
  app: { minHeight: "100vh", display: "flex", background: "#f4f6f9", color: "#182b40", fontFamily: "Inter, system-ui, sans-serif" },
  loading: { padding: 40, fontFamily: "system-ui" },
  sidebar: { width: 250, flexShrink: 0, background: "#172b43", color: "#fff", minHeight: "100vh", padding: "25px 16px", display: "flex", flexDirection: "column", boxSizing: "border-box" },
  brand: { display: "flex", alignItems: "center", gap: 12, padding: "0 9px 35px", color: "white", textDecoration: "none" },
  brandIcon: { width: 40, height: 40, borderRadius: 10, background: "#23845d", display: "grid", placeItems: "center", fontSize: 22, fontWeight: 800 },
  brandName: { fontWeight: 800, fontSize: 17, letterSpacing: 1.5 },
  brandSubtitle: { fontSize: 9, color: "#a9b8c8", letterSpacing: 1.2, marginTop: 3 },
  navLabel: { fontSize: 10, letterSpacing: 1.5, color: "#91a4b9", padding: "0 12px", marginBottom: 10, fontWeight: 700 },
  nav: { display: "grid", gap: 5 },
  navItem: { color: "#d9e3ed", textDecoration: "none", display: "flex", alignItems: "center", gap: 12, padding: "12px 13px", borderRadius: 8, fontSize: 13 },
  navActive: { background: "#29425e", color: "#fff", fontWeight: 700, textDecoration: "none", display: "block", padding: "12px 13px", borderRadius: 8, fontSize: 13 },
  soon: { marginLeft: "auto", fontSize: 9, color: "#9eafc1", border: "1px solid #53687e", padding: "2px 5px", borderRadius: 4 },
  sidebarBottom: { marginTop: "auto" },
  profile: { display: "flex", alignItems: "center", gap: 10, borderTop: "1px solid #3a5068", marginTop: 24, padding: "20px 5px 12px" },
  avatar: { width: 34, height: 34, borderRadius: "50%", background: "#23845d", display: "grid", placeItems: "center", fontWeight: 700 },
  profileName: { fontSize: 11, fontWeight: 700 },
  profileRole: { fontSize: 10, color: "#a9b8c8", marginTop: 3, textTransform: "capitalize" },
  backLink: { color: "#b9c8d7", fontSize: 11, textDecoration: "none", display: "block", padding: "12px 5px" },
  main: { flex: 1, minWidth: 0 },
  topbar: { minHeight: 70, padding: "15px 35px", background: "#fff", borderBottom: "1px solid #e3e8ee", display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12 },
  breadcrumb: { color: "#8190a0", fontSize: 11 },
  breadcrumbLink: { color: "#23845d", textDecoration: "none" },
  topCompany: { fontSize: 13, fontWeight: 700, marginTop: 4 },
  status: { fontSize: 11, color: "#18794e", background: "#eaf6ef", padding: "8px 11px", borderRadius: 20, whiteSpace: "nowrap" },
  content: { maxWidth: 1150, margin: "0 auto", padding: "30px 35px 20px" },
  backToList: { display: "inline-block", color: "#23845d", fontSize: 12, textDecoration: "none", marginBottom: 22 },
  headingRow: { display: "flex", justifyContent: "space-between", alignItems: "center", gap: 15, marginBottom: 25 },
  eyebrow: { fontSize: 10, color: "#23845d", fontWeight: 800, letterSpacing: 1.7 },
  heading: { fontSize: 28, margin: "7px 0", letterSpacing: -0.8 },
  subheading: { fontSize: 13, color: "#788797", margin: 0 },
  referenceBadge: { background: "#eaf5ef", color: "#176b4d", padding: "9px 13px", borderRadius: 7, fontSize: 12, fontWeight: 700 },
  panel: { background: "#fff", border: "1px solid #e3e8ee", borderRadius: 12, padding: 22, marginBottom: 18 },
  panelHeader: { display: "flex", justifyContent: "space-between", alignItems: "center" },
  panelTitle: { fontSize: 15, fontWeight: 750, margin: 0 },
  panelSubtitle: { fontSize: 11, color: "#8190a0", marginTop: 5 },
  sectionTitle: { fontSize: 13, margin: "25px 0 14px", paddingBottom: 9, borderBottom: "1px solid #edf0f3" },
  formGrid: { display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 15, marginTop: 15 },
  fullWidth: { gridColumn: "1 / -1" },
  label: { display: "block", fontSize: 11, fontWeight: 700, color: "#536477", marginBottom: 6 },
  input: { width: "100%", boxSizing: "border-box", padding: "11px 12px", border: "1px solid #dce3e9", borderRadius: 7, fontSize: 12, background: "#fff", color: "#182b40" },
  textarea: { width: "100%", minHeight: 85, boxSizing: "border-box", padding: 12, border: "1px solid #dce3e9", borderRadius: 7, fontSize: 12, fontFamily: "inherit", resize: "vertical", marginTop: 5 },
  formActions: { display: "flex", justifyContent: "flex-end", gap: 10, marginTop: 22, alignItems: "center" },
  cancelButton: { background: "#fff", color: "#536477", padding: "10px 15px", border: "1px solid #dce3e9", borderRadius: 7, cursor: "pointer", textDecoration: "none", fontSize: 12 },
  primaryButton: { background: "#176b4d", color: "white", padding: "11px 16px", border: 0, borderRadius: 7, cursor: "pointer", fontWeight: 700, fontSize: 12 },
  error: { background: "#fff0ef", color: "#b42318", padding: 13, borderRadius: 8, marginBottom: 18, fontSize: 12 },
  success: { background: "#eaf6ef", color: "#18794e", padding: 13, borderRadius: 8, marginBottom: 18, fontSize: 12 },
  comingSoon: { marginTop: 16, padding: 15, background: "#f4f6f9", borderRadius: 8, color: "#657587", fontSize: 12 },
  footer: { textAlign: "center", color: "#9aa6b2", fontSize: 9, letterSpacing: 1, padding: "20px 0" },
};
