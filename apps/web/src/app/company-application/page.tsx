"use client";

import { FormEvent, useState } from "react";
import { createClient } from "../../lib/supabase";

export default function CompanyApplicationPage() {
  const supabase = createClient();
  const [companyName, setCompanyName] = useState("");
  const [slug, setSlug] = useState("");
  const [contactName, setContactName] = useState("");
  const [phone, setPhone] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  function slugify(value: string) {
    return value.toLowerCase().trim().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMessage("");
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) {
      setMessage("Please sign in before submitting an application.");
      setBusy(false);
      return;
    }
    const { error } = await supabase.from("company_applications").insert({
      applicant_user_id: user.id,
      company_name: companyName.trim(),
      requested_slug: slugify(slug || companyName),
      contact_name: contactName.trim(),
      contact_email: user.email,
      contact_phone: phone.trim() || null,
      country_code: "GB",
    });
    setMessage(error ? error.message : "Application submitted. RoofCore will review it before creating your company workspace.");
    setBusy(false);
  }

  return (
    <main style={{ maxWidth: 650, margin: "40px auto", padding: 24, background: "white", borderRadius: 16 }}>
      <h1>Request company access</h1>
      <p style={{ color: "#617080", lineHeight: 1.5 }}>Company workspaces are created after approval by a RoofCore platform administrator. You won't have access to company data while your request is pending.</p>
      <form onSubmit={submit} style={{ display: "grid", gap: 14 }}>
        <label>Company name<input required value={companyName} onChange={e => { setCompanyName(e.target.value); if (!slug) setSlug(e.target.value); }} style={field}/></label>
        <label>Workspace address (short name)<input required value={slug} onChange={e => setSlug(e.target.value)} style={field}/></label>
        <label>Your name<input required value={contactName} onChange={e => setContactName(e.target.value)} style={field}/></label>
        <label>Contact telephone<input value={phone} onChange={e => setPhone(e.target.value)} style={field}/></label>
        <button disabled={busy} style={primary}>{busy ? "Submitting…" : "Submit for approval"}</button>
      </form>
      {message && <p role="status" style={{ background: "#eef4f8", padding: 12, borderRadius: 8 }}>{message}</p>}
    </main>
  );
}
const field = { display: "block", boxSizing: "border-box" as const, width: "100%", padding: 12, border: "1px solid #cbd5df", borderRadius: 8, marginTop: 6 };
const primary = { background: "#172d40", color: "white", padding: 13, border: 0, borderRadius: 8, fontWeight: 600 as const };
