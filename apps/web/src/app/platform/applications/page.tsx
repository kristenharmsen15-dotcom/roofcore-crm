"use client";

import { useEffect, useState } from "react";
import { createClient } from "../../../lib/supabase";

type Application = {
  id: string; company_name: string; requested_slug: string; contact_name: string;
  contact_email: string; contact_phone: string | null; created_at: string;
};

export default function PlatformApplicationsPage() {
  const supabase = createClient();
  const [rows, setRows] = useState<Application[]>([]);
  const [message, setMessage] = useState("Loading applications…");

  async function refresh() {
    const { data, error } = await supabase.from("company_applications")
      .select("id,company_name,requested_slug,contact_name,contact_email,contact_phone,created_at")
      .eq("status", "pending").order("created_at", { ascending: true });
    if (error) setMessage(error.message);
    else { setRows((data ?? []) as Application[]); setMessage(""); }
  }

  useEffect(() => { void refresh(); }, []);

  async function approve(id: string) {
    const { error } = await supabase.rpc("approve_company_application", { application_id: id, company_slug: null });
    setMessage(error ? error.message : "Company approved and owner membership created.");
    await refresh();
  }
  async function reject(id: string) {
    const notes = window.prompt("Reason for rejection (optional):") ?? "";
    const { error } = await supabase.rpc("reject_company_application", { application_id: id, notes });
    setMessage(error ? error.message : "Application rejected.");
    await refresh();
  }

  return (
    <main style={{ maxWidth: 950, margin: "36px auto", padding: 24 }}>
      <h1>Platform administration</h1>
      <p style={{ color: "#617080" }}>Pending company applications. Access is restricted by the database to platform administrators.</p>
      {message && <p role="status">{message}</p>}
      {rows.map(row => (
        <article key={row.id} style={{ background: "white", border: "1px solid #e1e6eb", borderRadius: 12, padding: 20, marginTop: 14 }}>
          <h2 style={{ marginTop: 0 }}>{row.company_name}</h2>
          <p>{row.contact_name} · {row.contact_email} {row.contact_phone ? `· ${row.contact_phone}` : ""}</p>
          <p style={{ color: "#617080" }}>Requested workspace: {row.requested_slug} · {new Date(row.created_at).toLocaleDateString()}</p>
          <div style={{ display: "flex", gap: 10 }}>
            <button onClick={() => approve(row.id)} style={approveButton}>Approve company</button>
            <button onClick={() => reject(row.id)} style={rejectButton}>Reject</button>
          </div>
        </article>
      ))}
    </main>
  );
}
const approveButton = { background: "#176b4d", color: "white", padding: "10px 14px", border: 0, borderRadius: 8, cursor: "pointer" };
const rejectButton = { background: "white", color: "#a22", padding: "10px 14px", border: "1px solid #d9b5b5", borderRadius: 8, cursor: "pointer" };
