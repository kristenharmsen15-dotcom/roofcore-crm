"use client";

import { FormEvent, useState } from "react";
import Link from "next/link";
import { createClient } from "../../lib/supabase";

export default function AuthPage() {
  const supabase = createClient();
  const [mode, setMode] = useState<"login" | "register">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setMessage("");
    try {
      if (mode === "login") {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
        window.location.href = "/dashboard";
      } else {
        const { error } = await supabase.auth.signUp({
          email,
          password,
          options: { emailRedirectTo: `${window.location.origin}/auth/callback` },
        });
        if (error) throw error;
        setMessage("Account created. Check your email to confirm your address, then sign in and submit your company application.");
      }
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Something went wrong.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main style={{ minHeight: "100vh", display: "grid", placeItems: "center", padding: 20 }}>
      <section style={{ width: "100%", maxWidth: 440, background: "white", padding: 30, borderRadius: 16, border: "1px solid #e1e6eb" }}>
        <Link href="/" style={{ color: "#47647c", textDecoration: "none" }}>← RoofCore</Link>
        <h1>{mode === "login" ? "Welcome back" : "Create your account"}</h1>
        <p style={{ color: "#617080" }}>Sign in to access your roofing workspace, or create an account to request company access.</p>
        <form onSubmit={submit} style={{ display: "grid", gap: 14 }}>
          <label>Email address<input required type="email" autoComplete="email" value={email} onChange={e => setEmail(e.target.value)} style={field}/></label>
          <label>Password<input required minLength={8} type="password" autoComplete={mode === "login" ? "current-password" : "new-password"} value={password} onChange={e => setPassword(e.target.value)} style={field}/></label>
          <button disabled={busy} style={primary}>{busy ? "Please wait…" : mode === "login" ? "Sign in" : "Create account"}</button>
        </form>
        {message && <p role="status" style={{ background: "#eef4f8", padding: 12, borderRadius: 8, lineHeight: 1.5 }}>{message}</p>}
        <button onClick={() => { setMode(mode === "login" ? "register" : "login"); setMessage(""); }} style={switcher}>
          {mode === "login" ? "New to RoofCore? Create an account" : "Already registered? Sign in"}
        </button>
      </section>
    </main>
  );
}
const field = { display: "block", boxSizing: "border-box" as const, width: "100%", padding: 12, border: "1px solid #cbd5df", borderRadius: 8, marginTop: 6 };
const primary = { background: "#172d40", color: "white", padding: 13, border: 0, borderRadius: 8, fontWeight: 600 as const, cursor: "pointer" };
const switcher = { marginTop: 18, background: "transparent", border: 0, color: "#315f82", cursor: "pointer", padding: 0 };
