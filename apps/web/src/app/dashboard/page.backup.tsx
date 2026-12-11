"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { createClient } from "../../lib/supabase";

type AppRow = { id: string; company_name: string; status: string; review_notes: string | null };
type Membership = { role: string; companies: { name: string; slug: string } | null };

export default function DashboardPage() {
  const supabase = createClient();
  const [email, setEmail] = useState("");
  const [applications, setApplications] = useState<AppRow[]>([]);
  const [companies, setCompanies] = useState<Membership[]>([]);
  const [error, setError] = useState("");

  useEffect(() => {
    async function load() {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) { window.location.href = "/auth"; return; }
      setEmail(user.email ?? "");
      const [apps, memberships] = await Promise.all([
        supabase.from("company_applications").select("id,company_name,status,review_notes").order("created_at", { ascending: false }),
        supabase.from("company_memberships").select("role,companies(name,slug)").eq("user_id", user.id).eq("active", true),
      ]);
      if (apps.error) setError(apps.error.message);
      else setApplications((apps.data ?? []) as AppRow[]);
      if (memberships.error) setError(memberships.error.message);
      else setCompanies((memberships.data ?? []) as unknown as Membership[]);
    }
    void load();
  }, []);

  async function signOut() {
    await supabase.auth.signOut();
    window.location.href = "/";
  }

  return (
    <main style={{ maxWidth: 900, margin: "36px auto", padding: 24 }}>
      <header style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12 }}>
        <div><div style={{ color: "#617080", fontSize: 12 }}>ROOFCORE WORKSPACE</div><h1 style={{ margin: "6px 0" }}>Your dashboard</h1><div style={{ color: "#617080" }}>{email}</div></div>
        <button onClick={signOut} style={button}>Sign out</button>
      </header>
      {error && <p role="alert">{error}</p>}
      {companies.length > 0 ? (
        <section style={panel}>
          <h2>Your companies</h2>
          {companies.map((m, i) => <p key={i}><strong>{m.companies?.name ?? "Company"}</strong> · {m.role}</p>)}
          <p>Company workspace access is active. Building and job modules are the next rollout.</p>
        </section>
      ) : (
        <section style={panel}>
          <h2>No approved company workspace yet</h2>
          <p style={{ color: "#617080" }}>Submit a company application or check the status of an existing request.</p>
          <Link href="/company-application" style={linkButton}>Apply for company access</Link>
        </section>
      )}
      <section style={panel}>
        <h2>Company applications</h2>
        {applications.length === 0 ? <p style={{ color: "#617080" }}>No applications submitted.</p> : applications.map(app => (
          <article key={app.id} style={{ borderTop: "1px solid #e1e6eb", padding: "14px 0" }}>
            <strong>{app.company_name}</strong>
            <span style={{ marginLeft: 10, textTransform: "capitalize", color: app.status === "approved" ? "#18794e" : app.status === "rejected" ? "#b42318" : "#8a5a00" }}>{app.status}</span>
            {app.review_notes && <p>{app.review_notes}</p>}
          </article>
        ))}
      </section>
    </main>
  );
}
const panel = { background: "white", padding: 22, borderRadius: 14, border: "1px solid #e1e6eb", marginTop: 20 };
const button = { border: "1px solid #cbd5df", background: "white", borderRadius: 8, padding: "10px 14px", cursor: "pointer" };
const linkButton = { display: "inline-block", background: "#172d40", color: "white", padding: "12px 16px", borderRadius: 8, textDecoration: "none" };
