
"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createClient } from "../../lib/supabase";

type Membership = {
  company_id: string;
  role: string;
  companies: { name: string; slug: string }[] | null;
};

type Employee = {
  id: string;
  full_name: string | null;
  phone: string | null;
  employee_number: string | null;
  role: string;
  active: boolean;
  created_at: string;
};

const roles = ["owner", "admin", "manager", "supervisor", "worker"];

const roleLabels: Record<string, string> = {
  owner: "Owner",
  admin: "Administrator",
  manager: "Manager",
  supervisor: "Supervisor",
  worker: "Worker",
};

export default function EmployeesPage() {
  const supabase = createClient();
  const router = useRouter();

  const [memberships, setMemberships] = useState<Membership[]>([]);
  const [companyId, setCompanyId] = useState("");
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("active");
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState("");
const [inviteEmail, setInviteEmail] = useState("");
const [inviteName, setInviteName] = useState("");
const [inviteNumber, setInviteNumber] = useState("");
const [inviteRole, setInviteRole] = useState("worker");
const [inviting, setInviting] = useState(false);
const [inviteMessage, setInviteMessage] = useState("");

  const selectedCompany = memberships.find(
    (membership) => membership.company_id === companyId
  );

  const canManage = ["owner", "admin"].includes(
    selectedCompany?.role ?? ""
  );

  useEffect(() => {
    void loadMemberships();
  }, []);

  useEffect(() => {
    if (companyId) {
      void loadEmployees(companyId);
    }
  }, [companyId]);

  async function loadMemberships() {
    setLoading(true);

    const { data: authData } = await supabase.auth.getUser();

    if (!authData.user) {
      router.push("/auth");
      return;
    }

    const { data, error } = await supabase
      .from("company_memberships")
      .select("company_id,role,companies(name,slug)")
      .eq("user_id", authData.user.id)
      .eq("active", true);

    if (error) {
      setMessage(error.message);
      setLoading(false);
      return;
    }

    const available = (data ?? []) as Membership[];
    setMemberships(available);

    if (available.length > 0) {
      setCompanyId(available[0].company_id);
    } else {
      setMessage("No active company membership found.");
    }

    setLoading(false);
  }

  async function loadEmployees(id: string) {
    setLoading(true);
    setMessage("");

    const { data: membershipData, error: membershipError } =
      await supabase
        .from("company_memberships")
        .select("user_id,employee_number,role,active,created_at")
        .eq("company_id", id)
        .order("created_at", { ascending: true });

    if (membershipError) {
      setMessage(membershipError.message);
      setEmployees([]);
      setLoading(false);
      return;
    }

    const membershipsForCompany = membershipData ?? [];
    const userIds = membershipsForCompany.map((item) => item.user_id);

    if (userIds.length === 0) {
      setEmployees([]);
      setLoading(false);
      return;
    }

    const { data: profileData, error: profileError } = await supabase
      .from("profiles")
      .select("id,full_name,phone")
      .in("id", userIds);

    if (profileError) {
      setMessage(profileError.message);
      setEmployees([]);
      setLoading(false);
      return;
    }

    const profileMap = new Map(
      (profileData ?? []).map((profile) => [profile.id, profile])
    );

    const combined: Employee[] = membershipsForCompany.map((membership) => {
      const profile = profileMap.get(membership.user_id);

      return {
        id: membership.user_id,
        full_name: profile?.full_name ?? null,
        phone: profile?.phone ?? null,
        employee_number: membership.employee_number,
        role: membership.role,
        active: membership.active,
        created_at: membership.created_at,
      };
    });

    setEmployees(combined);
    setLoading(false);
  }
async function handleInvite(event: FormEvent<HTMLFormElement>) {
  event.preventDefault();

  if (!companyId) {
    setInviteMessage("Please select a company first.");
    return;
  }

  setInviting(true);
  setInviteMessage("");

  try {
    const response = await fetch("/api/employees/invite", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        company_id: companyId,
        email: inviteEmail,
        full_name: inviteName,
        employee_number: inviteNumber,
        role: inviteRole,
      }),
    });

    const result = await response.json();

    if (!response.ok) {
      setInviteMessage(result.error || "Invitation failed.");
      return;
    }

    setInviteMessage(result.message || "Invitation sent successfully.");

    setInviteEmail("");
    setInviteName("");
    setInviteNumber("");
    setInviteRole("worker");

    await loadEmployees(companyId);
  } catch {
    setInviteMessage("Unable to contact the invitation service.");
  } finally {
    setInviting(false);
  }
}
  const filteredEmployees = useMemo(() => {
    const term = search.trim().toLowerCase();

    return employees.filter((employee) => {
      const matchesSearch =
        !term ||
        employee.full_name?.toLowerCase().includes(term) ||
        employee.employee_number?.toLowerCase().includes(term) ||
        employee.phone?.toLowerCase().includes(term);

      const matchesRole =
        roleFilter === "all" || employee.role === roleFilter;

      const matchesStatus =
        statusFilter === "all" ||
        (statusFilter === "active" && employee.active) ||
        (statusFilter === "inactive" && !employee.active);

      return matchesSearch && matchesRole && matchesStatus;
    });
  }, [employees, search, roleFilter, statusFilter]);

  return (
    <main style={styles.page}>
      <aside style={styles.sidebar}>
        <div style={styles.brand}>ROOFCORE</div>
        <div style={styles.brandSub}>ROOFING OPERATIONS</div>

        <nav style={styles.nav}>
          <Link href="/dashboard" style={styles.navLink}>Overview</Link>
          <Link href="/buildings" style={styles.navLink}>Buildings</Link>
          <Link href="/jobs" style={styles.navLink}>Jobs</Link>
          <Link href="/employees" style={styles.activeNavLink}>Employees</Link>
        </nav>

        <div style={styles.sidebarBottom}>
          <Link href="/dashboard" style={styles.navLink}>Back to dashboard</Link>
        </div>
      </aside>

      <section style={styles.content}>
        <header style={styles.header}>
          <div>
            <div style={styles.eyebrow}>WORKFORCE MANAGEMENT</div>
            <h1 style={styles.heading}>Employees</h1>
            <p style={styles.subtitle}>
              Company employee directory and workforce information.
            </p>
          </div>
        </header>

        {memberships.length > 1 && (
          <div style={styles.companySelector}>
            <label style={styles.label}>Company workspace</label>
            <select
              value={companyId}
              onChange={(event) => setCompanyId(event.target.value)}
              style={styles.input}
            >
              {memberships.map((membership) => (
                <option key={membership.company_id} value={membership.company_id}>
                  {membership.companies?.[0]?.name ?? "Company"}
                </option>
              ))}
            </select>
          </div>
        )}

        <div style={styles.summaryGrid}>
          <div style={styles.summaryCard}>
            <div style={styles.summaryLabel}>Total employees</div>
            <div style={styles.summaryValue}>{employees.length}</div>
          </div>
          <div style={styles.summaryCard}>
            <div style={styles.summaryLabel}>Active employees</div>
            <div style={styles.summaryValue}>
              {employees.filter((employee) => employee.active).length}
            </div>
          </div>
          <div style={styles.summaryCard}>
            <div style={styles.summaryLabel}>Workers</div>
            <div style={styles.summaryValue}>
              {employees.filter((employee) => employee.role === "worker").length}
            </div>
          </div>
        </div>

        <section style={styles.panel}>
          <div style={styles.panelHeader}>
            <div>
              <h2 style={styles.panelTitle}>Employee directory</h2>
              <p style={styles.panelSubtitle}>
                {selectedCompany?.companies?.[0]?.name ?? "Company employees"}
              </p>
            </div>
            {canManage && (
              <span style={styles.permissionNote}>
                Administrator access
              </span>
            )}
          </div>

          {canManage && (
            <form
              onSubmit={handleInvite}
              style={{
                background: "#f7f9fb",
                border: "1px solid #e1e7ed",
                borderRadius: 10,
                padding: 20,
                marginBottom: 24,
              }}
            >
              <h3 style={{ margin: "0 0 16px", fontSize: 16 }}>
                Invite an employee
              </h3>

              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(2, minmax(0, 1fr))",
                  gap: 12,
                }}
              >
                <input
                  required
                  type="text"
                  placeholder="Employee full name"
                  value={inviteName}
                  onChange={(event) => setInviteName(event.target.value)}
                  style={styles.searchInput}
                />

                <input
                  required
                  type="email"
                  placeholder="Employee email address"
                  value={inviteEmail}
                  onChange={(event) => setInviteEmail(event.target.value)}
                  style={styles.searchInput}
                />

                <input
                  type="text"
                  placeholder="Employee number (optional)"
                  value={inviteNumber}
                  onChange={(event) => setInviteNumber(event.target.value)}
                  style={styles.searchInput}
                />

                <select
                  value={inviteRole}
                  onChange={(event) => setInviteRole(event.target.value)}
                  style={styles.filterInput}
                >
                  <option value="worker">Worker</option>
                  <option value="supervisor">Supervisor</option>
                  <option value="manager">Manager</option>
                  {selectedCompany?.role === "owner" && (
                    <option value="admin">Administrator</option>
                  )}
                </select>
              </div>

              <button
                type="submit"
                disabled={inviting}
                style={{
                  marginTop: 16,
                  padding: "11px 18px",
                  background: "#176b4d",
                  color: "white",
                  border: 0,
                  borderRadius: 8,
                  fontWeight: 700,
                  cursor: inviting ? "wait" : "pointer",
                  opacity: inviting ? 0.65 : 1,
                }}
              >
                {inviting ? "Sending invitation..." : "Send employee invitation"}
              </button>

              {inviteMessage && (
                <p
                  role="status"
                  style={{
                    marginBottom: 0,
                    marginTop: 12,
                    fontSize: 13,
                    color: inviteMessage.toLowerCase().includes("sent")
                      ? "#176b4d"
                      : "#a22",
                  }}
                >
                  {inviteMessage}
                </p>
              )}
            </form>
          )}

          <div style={styles.filters}>

            <input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search name, employee number or phone..."
              style={styles.searchInput}
            />

            <select
              value={roleFilter}
              onChange={(event) => setRoleFilter(event.target.value)}
              style={styles.filterInput}
            >
              <option value="all">All roles</option>
              {roles.map((role) => (
                <option key={role} value={role}>
                  {roleLabels[role]}
                </option>
              ))}
            </select>

            <select
              value={statusFilter}
              onChange={(event) => setStatusFilter(event.target.value)}
              style={styles.filterInput}
            >
              <option value="active">Active employees</option>
              <option value="inactive">Inactive employees</option>
              <option value="all">All employees</option>
            </select>
          </div>

          {message && <div style={styles.message}>{message}</div>}

          {loading ? (
            <p style={styles.empty}>Loading employees...</p>
          ) : filteredEmployees.length === 0 ? (
            <p style={styles.empty}>No employees match your filters.</p>
          ) : (
            <div style={styles.tableWrap}>
              <table style={styles.table}>
                <thead>
                  <tr>
                    <th style={styles.th}>Employee</th>
                    <th style={styles.th}>Employee number</th>
                    <th style={styles.th}>Phone</th>
                    <th style={styles.th}>Role</th>
                    <th style={styles.th}>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredEmployees.map((employee) => (
                    <tr key={employee.id}>
                      <td style={styles.td}>
                        <strong>{employee.full_name || "Name not provided"}</strong>
                      </td>
                      <td style={styles.td}>
                        {employee.employee_number || "—"}
                      </td>
                      <td style={styles.td}>{employee.phone || "—"}</td>
                      <td style={styles.td}>
                        {roleLabels[employee.role] ?? employee.role}
                      </td>
                      <td style={styles.td}>
                        <span
                          style={{
                            ...styles.status,
                            ...(employee.active
                              ? styles.activeStatus
                              : styles.inactiveStatus),
                          }}
                        >
                          {employee.active ? "Active" : "Inactive"}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <div style={styles.footerNote}>
            {filteredEmployees.length} employee
            {filteredEmployees.length === 1 ? "" : "s"} displayed
          </div>
        </section>

        <p style={styles.securityNote}>
          Employee information is protected by company membership permissions.
          Employee invitations and role management will be added in the next stage.
        </p>
      </section>
    </main>
  );
}

const styles: Record<string, React.CSSProperties> = {
  page: {
    minHeight: "100vh",
    display: "flex",
    background: "#f4f6f8",
    color: "#17212b",
  },
  sidebar: {
    width: 245,
    background: "#142536",
    color: "white",
    padding: "30px 20px",
    display: "flex",
    flexDirection: "column",
    flexShrink: 0,
  },
  brand: {
    fontSize: 24,
    fontWeight: 800,
    letterSpacing: 2,
  },
  brandSub: {
    color: "#8fa2b5",
    fontSize: 9,
    letterSpacing: 2,
    marginTop: 5,
    marginBottom: 42,
  },
  nav: {
    display: "flex",
    flexDirection: "column",
    gap: 8,
  },
  navLink: {
    color: "#c5d0da",
    textDecoration: "none",
    padding: "12px 14px",
    borderRadius: 8,
    fontSize: 14,
  },
  activeNavLink: {
    color: "white",
    background: "#28445e",
    textDecoration: "none",
    padding: "12px 14px",
    borderRadius: 8,
    fontSize: 14,
    fontWeight: 700,
  },
  sidebarBottom: {
    marginTop: "auto",
    borderTop: "1px solid #34495c",
    paddingTop: 20,
  },
  content: {
    flex: 1,
    minWidth: 0,
    padding: "38px 42px",
  },
  header: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 28,
  },
  eyebrow: {
    color: "#65788a",
    fontSize: 11,
    fontWeight: 800,
    letterSpacing: 1.5,
  },
  heading: {
    fontSize: 30,
    margin: "8px 0",
  },
  subtitle: {
    color: "#718096",
    margin: 0,
  },
  companySelector: {
    maxWidth: 360,
    marginBottom: 20,
  },
  label: {
    display: "block",
    fontSize: 12,
    fontWeight: 700,
    marginBottom: 7,
  },
  input: {
    width: "100%",
    padding: 11,
    border: "1px solid #d5dde5",
    borderRadius: 8,
    background: "white",
  },
  summaryGrid: {
    display: "grid",
    gridTemplateColumns: "repeat(3, minmax(0, 1fr))",
    gap: 16,
    marginBottom: 24,
  },
  summaryCard: {
    background: "white",
    border: "1px solid #e1e7ed",
    borderRadius: 12,
    padding: 20,
  },
  summaryLabel: {
    color: "#718096",
    fontSize: 13,
  },
  summaryValue: {
    fontSize: 27,
    fontWeight: 800,
    marginTop: 9,
  },
  panel: {
    background: "white",
    border: "1px solid #e1e7ed",
    borderRadius: 12,
    padding: 24,
  },
  panelHeader: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    gap: 16,
    marginBottom: 22,
  },
  panelTitle: {
    margin: 0,
    fontSize: 19,
  },
  panelSubtitle: {
    color: "#718096",
    fontSize: 13,
    margin: "6px 0 0",
  },
  permissionNote: {
    color: "#176b4d",
    background: "#e7f4ed",
    padding: "7px 10px",
    borderRadius: 7,
    fontSize: 11,
    fontWeight: 700,
  },
  filters: {
    display: "grid",
    gridTemplateColumns: "minmax(220px, 1fr) 170px 180px",
    gap: 10,
    marginBottom: 20,
  },
  searchInput: {
    padding: 11,
    border: "1px solid #d5dde5",
    borderRadius: 8,
    minWidth: 0,
  },
  filterInput: {
    padding: 11,
    border: "1px solid #d5dde5",
    borderRadius: 8,
    background: "white",
  },
  message: {
    padding: 12,
    borderRadius: 8,
    background: "#fff2e5",
    color: "#8a4b12",
    marginBottom: 16,
    fontSize: 13,
  },
  empty: {
    color: "#718096",
    padding: "25px 0",
    textAlign: "center",
  },
  tableWrap: {
    overflowX: "auto",
  },
  table: {
    width: "100%",
    borderCollapse: "collapse",
    textAlign: "left",
    fontSize: 13,
  },
  th: {
    padding: "12px 10px",
    color: "#718096",
    borderBottom: "1px solid #e1e7ed",
    fontSize: 11,
    textTransform: "uppercase",
    letterSpacing: 0.5,
  },
  td: {
    padding: "15px 10px",
    borderBottom: "1px solid #edf0f3",
    verticalAlign: "middle",
  },
  status: {
    display: "inline-block",
    padding: "5px 9px",
    borderRadius: 20,
    fontSize: 11,
    fontWeight: 700,
  },
  activeStatus: {
    background: "#e5f4eb",
    color: "#176b4d",
  },
  inactiveStatus: {
    background: "#f1f2f4",
    color: "#687482",
  },
  footerNote: {
    color: "#8794a1",
    fontSize: 11,
    marginTop: 16,
  },
  securityNote: {
    color: "#718096",
    fontSize: 12,
    marginTop: 20,
  },
};
