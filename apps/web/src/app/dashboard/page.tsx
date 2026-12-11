
"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { createClient } from "../../lib/supabase";

type AppRow = {
  id: string;
  company_name: string;
  status: string;
  review_notes: string | null;
};

type Membership = {
  role: string;
  companies: { name: string; slug: string } | null;
};

const navigation = [
  { label: "Dashboard", icon: "⌂", href: "/dashboard", active: true },
  { label: "Buildings", icon: "▦", href: "#", active: false },
  { label: "Jobs", icon: "▤", href: "#", active: false },
  { label: "Employees", icon: "♙", href: "#", active: false },
  { label: "Time Tracking", icon: "◷", href: "#", active: false },
  { label: "Documents", icon: "▧", href: "#", active: false },
];

export default function DashboardPage() {
  const supabase = createClient();

  const [email, setEmail] = useState("");
  const [applications, setApplications] = useState<AppRow[]>([]);
  const [companies, setCompanies] = useState<Membership[]>([]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function load() {
      const { data: { user } } = await supabase.auth.getUser();

      if (!user) {
        window.location.href = "/auth";
        return;
      }

      setEmail(user.email ?? "");

      const [apps, memberships] = await Promise.all([
        supabase
          .from("company_applications")
          .select("id,company_name,status,review_notes")
          .order("created_at", { ascending: false }),
        supabase
          .from("company_memberships")
          .select("role,companies(name,slug)")
          .eq("user_id", user.id)
          .eq("active", true),
      ]);

      if (apps.error) setError(apps.error.message);
      else setApplications((apps.data ?? []) as AppRow[]);

      if (memberships.error) setError(memberships.error.message);
      else setCompanies((memberships.data ?? []) as unknown as Membership[]);

      setLoading(false);
    }

    void load();
  }, []);

  async function signOut() {
    await supabase.auth.signOut();
    window.location.href = "/";
  }

  const companyName = companies[0]?.companies?.name ?? "Your company";
  const companyRole = companies[0]?.role ?? "Member";

  return (
    <div style={styles.app}>
      <aside style={styles.sidebar}>
        <div style={styles.brand}>
          <div style={styles.brandIcon}>R</div>
          <div>
            <div style={styles.brandName}>ROOFCORE</div>
            <div style={styles.brandSubtitle}>ROOFING MANAGEMENT</div>
          </div>
        </div>

        <div style={styles.navLabel}>WORKSPACE</div>

        <nav style={styles.nav}>
          {navigation.map((item) => (
            <Link
              key={item.label}
              href={item.href}
              style={{
                ...styles.navItem,
                ...(item.active ? styles.navActive : {}),
                opacity: item.active ? 1 : 0.65,
              }}
              onClick={(event) => {
                if (!item.active) event.preventDefault();
              }}
              title={item.active ? "Dashboard" : "Coming soon"}
            >
              <span style={styles.navIcon}>{item.icon}</span>
              <span>{item.label}</span>
              {!item.active && <span style={styles.soon}>Soon</span>}
            </Link>
          ))}
        </nav>

        <div style={styles.sidebarBottom}>
          <div style={styles.navLabel}>ACCOUNT</div>
          <Link href="#" style={styles.navItem} onClick={(event) => event.preventDefault()}>
            <span style={styles.navIcon}>⚙</span>
            Settings
            <span style={styles.soon}>Soon</span>
          </Link>

          <div style={styles.profile}>
            <div style={styles.avatar}>
              {email ? email.charAt(0).toUpperCase() : "U"}
            </div>
            <div style={{ minWidth: 0 }}>
              <div style={styles.profileEmail}>{email}</div>
              <div style={styles.profileRole}>{companyRole}</div>
            </div>
          </div>

          <button onClick={signOut} style={styles.signOut}>
            Sign out ↗
          </button>
        </div>
      </aside>

      <main style={styles.main}>
        <header style={styles.topbar}>
          <div>
            <div style={styles.breadcrumb}>Workspace / Dashboard</div>
            <div style={styles.topCompany}>{companyName}</div>
          </div>
          <div style={styles.status}>
            <span style={styles.statusDot} />
            Workspace active
          </div>
        </header>

        <div style={styles.content}>
          <div style={styles.welcome}>
            <div>
              <div style={styles.eyebrow}>OVERVIEW</div>
              <h1 style={styles.heading}>Your dashboard</h1>
              <p style={styles.subheading}>
                Welcome to your RoofCore workspace. Here's your company overview.
              </p>
            </div>
            <div style={styles.dateLabel}>
              ROOFCORE CRM
            </div>
          </div>

          {error && <div style={styles.error}>{error}</div>}

          {loading ? (
            <div style={styles.panel}>Loading your company workspace...</div>
          ) : companies.length > 0 ? (
            <>
              <section style={styles.metrics}>
                {[
                  { label: "ACTIVE JOBS", value: "—", note: "Job management coming soon", icon: "▤" },
                  { label: "BUILDINGS", value: "—", note: "Building profiles coming soon", icon: "▦" },
                  { label: "EMPLOYEES", value: "—", note: "Employee management coming soon", icon: "♙" },
                  { label: "HOURS LOGGED", value: "—", note: "Time tracking coming soon", icon: "◷" },
                ].map((metric) => (
                  <div key={metric.label} style={styles.metricCard}>
                    <div style={styles.metricTop}>
                      <span style={styles.metricLabel}>{metric.label}</span>
                      <span style={styles.metricIcon}>{metric.icon}</span>
                    </div>
                    <div style={styles.metricValue}>{metric.value}</div>
                    <div style={styles.metricNote}>{metric.note}</div>
                  </div>
                ))}
              </section>

              <section style={styles.panel}>
                <div style={styles.panelHeader}>
                  <div>
                    <div style={styles.panelTitle}>Company workspace</div>
                    <div style={styles.panelSubtitle}>Your active company membership</div>
                  </div>
                  <span style={styles.ownerBadge}>{companyRole}</span>
                </div>

                <div style={styles.companyDetails}>
                  <div style={styles.companyIcon}>⌂</div>
                  <div>
                    <div style={styles.companyName}>{companyName}</div>
                    <div style={styles.panelSubtitle}>Company workspace access is active.</div>
                  </div>
                </div>
              </section>

              <section style={styles.panel}>
                <div style={styles.panelHeader}>
                  <div>
                    <div style={styles.panelTitle}>Company applications</div>
                    <div style={styles.panelSubtitle}>Registration and approval history</div>
                  </div>
                </div>

                {applications.length === 0 ? (
                  <p style={styles.panelSubtitle}>No applications submitted.</p>
                ) : (
                  applications.map((app) => (
                    <div key={app.id} style={styles.application}>
                      <div>
                        <div style={styles.companyName}>{app.company_name}</div>
                        {app.review_notes && (
                          <div style={styles.panelSubtitle}>{app.review_notes}</div>
                        )}
                      </div>
                      <span
                        style={{
                          ...styles.ownerBadge,
                          ...(app.status === "approved" ? styles.approvedBadge : {}),
                        }}
                      >
                        {app.status}
                      </span>
                    </div>
                  ))
                )}
              </section>
            </>
          ) : (
            <section style={styles.panel}>
              <h2>No approved company workspace yet</h2>
              <p style={styles.panelSubtitle}>
                Submit a company application or check the status of an existing request.
              </p>
              <Link href="/company-application" style={styles.applyButton}>
                Apply for company access
              </Link>
            </section>
          )}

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
  brandSubtitle: { fontSize: 9, color: "#a9b8c8", letterSpacing: 1.2, marginTop: 3 },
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
  navActive: { background: "#29425e", color: "#fff", fontWeight: 700 },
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
  profileEmail: {
    fontSize: 11,
    overflow: "hidden",
    textOverflow: "ellipsis",
    whiteSpace: "nowrap",
    maxWidth: 155,
  },
  profileRole: { fontSize: 10, color: "#a9b8c8", marginTop: 3, textTransform: "capitalize" },
  signOut: {
    width: "100%",
    padding: 10,
    border: "1px solid #53687e",
    borderRadius: 7,
    color: "#d9e3ed",
    background: "transparent",
    cursor: "pointer",
    textAlign: "left",
    fontSize: 12,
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
  statusDot: {
    display: "inline-block",
    width: 7,
    height: 7,
    borderRadius: "50%",
    background: "#23945e",
    marginRight: 7,
  },
  content: { maxWidth: 1250, margin: "0 auto", padding: "35px 35px 20px" },
  welcome: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    gap: 15,
    marginBottom: 27,
  },
  eyebrow: { fontSize: 10, color: "#23845d", fontWeight: 800, letterSpacing: 1.7 },
  heading: { fontSize: 28, margin: "7px 0", letterSpacing: -0.8 },
  subheading: { fontSize: 13, color: "#788797", margin: 0 },
  dateLabel: { fontSize: 10, color: "#8190a0", letterSpacing: 1.2 },
  metrics: {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fit, minmax(190px, 1fr))",
    gap: 15,
    marginBottom: 20,
  },
  metricCard: {
    background: "#fff",
    border: "1px solid #e3e8ee",
    borderRadius: 12,
    padding: 18,
  },
  metricTop: { display: "flex", justifyContent: "space-between", alignItems: "center" },
  metricLabel: { fontSize: 10, color: "#8190a0", letterSpacing: 0.8, fontWeight: 700 },
  metricIcon: { color: "#23845d", fontSize: 18 },
  metricValue: { fontSize: 29, fontWeight: 750, marginTop: 15 },
  metricNote: { fontSize: 10, color: "#91a0ae", marginTop: 5 },
  panel: {
    background: "#fff",
    border: "1px solid #e3e8ee",
    borderRadius: 12,
    padding: 22,
    marginBottom: 18,
  },
  panelHeader: {
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
    paddingBottom: 17,
    borderBottom: "1px solid #edf0f3",
  },
  panelTitle: { fontSize: 15, fontWeight: 750 },
  panelSubtitle: { fontSize: 11, color: "#8190a0", marginTop: 5 },
  ownerBadge: {
    background: "#edf1f5",
    color: "#536477",
    borderRadius: 20,
    padding: "6px 11px",
    fontSize: 10,
    textTransform: "capitalize",
  },
  approvedBadge: { background: "#e7f5ec", color: "#18794e" },
  companyDetails: { display: "flex", alignItems: "center", gap: 13, paddingTop: 18 },
  companyIcon: {
    width: 42,
    height: 42,
    borderRadius: 9,
    background: "#eaf5ef",
    color: "#23845d",
    display: "grid",
    placeItems: "center",
    fontSize: 23,
  },
  companyName: { fontSize: 13, fontWeight: 700 },
  application: {
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
    padding: "15px 0",
    borderBottom: "1px solid #edf0f3",
  },
  error: {
    background: "#fff0ef",
    color: "#b42318",
    padding: 13,
    borderRadius: 8,
    marginBottom: 18,
    fontSize: 12,
  },
  applyButton: {
    display: "inline-block",
    marginTop: 12,
    background: "#172b43",
    color: "#fff",
    textDecoration: "none",
    padding: "11px 15px",
    borderRadius: 7,
  },
  footer: {
    textAlign: "center",
    color: "#9aa6b2",
    fontSize: 9,
    letterSpacing: 1,
    padding: "20px 0",
  },
};
