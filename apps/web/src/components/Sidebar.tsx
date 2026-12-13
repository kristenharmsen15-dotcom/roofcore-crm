
"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { createClient } from "../lib/supabase";

type Membership = {
  role: string;
  companies: { name: string; slug: string } | null;
};

const navigation = [
  { label: "Dashboard", icon: "⌂", href: "/dashboard", active: true },
  { label: "Buildings", icon: "▦", href: "/buildings", active: true },
  { label: "Jobs", icon: "▤", href: "/jobs", active: true },
  { label: "Suppliers", icon: "▣", href: "/suppliers", active: true },
  { label: "Employees", icon: "♙", href: "/employees", active: true },
  { label: "Time Clock", icon: "◷", href: "/time-clock", active: true },
  { label: "Documents", icon: "▧", href: "#", active: false },
];

export default function Sidebar() {
  const supabase = createClient();
  const pathname = usePathname();

  const [email, setEmail] = useState("");
  const [companyRole, setCompanyRole] = useState("Member");

  useEffect(() => {
    async function load() {
      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (!user) {
        window.location.href = "/auth";
        return;
      }

      setEmail(user.email ?? "");

      const { data, error } = await supabase
        .from("company_memberships")
        .select("role,companies(name,slug)")
        .eq("user_id", user.id)
        .eq("active", true)
        .limit(1);

      if (!error && data && data.length > 0) {
        const membership = data[0] as unknown as Membership;
        setCompanyRole(membership.role);
      }
    }

    void load();
  }, []);

  async function signOut() {
    await supabase.auth.signOut();
    window.location.href = "/";
  }

  return (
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
        {navigation.map((item) => {
          const isActive =
            item.href !== "#" &&
            (pathname === item.href ||
              pathname.startsWith(item.href + "/"));

          return (
            <Link
              key={item.label}
              href={item.href}
              style={{
                ...styles.navItem,
                ...(isActive ? styles.navActive : {}),
                opacity: item.active ? 1 : 0.65,
              }}
              onClick={(event) => {
                if (!item.active) event.preventDefault();
              }}
              title={item.active ? item.label : "Coming soon"}
            >
              <span style={styles.navIcon}>{item.icon}</span>
              <span>{item.label}</span>
              {!item.active && <span style={styles.soon}>Soon</span>}
            </Link>
          );
        })}
      </nav>

      <div style={styles.sidebarBottom}>
        <div style={styles.navLabel}>ACCOUNT</div>

        <Link
          href="#"
          style={styles.navItem}
          onClick={(event) => event.preventDefault()}
        >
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
  );
}

const styles: { [key: string]: React.CSSProperties } = {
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
  profileRole: {
    fontSize: 10,
    color: "#a9b8c8",
    marginTop: 3,
    textTransform: "capitalize",
  },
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
};
