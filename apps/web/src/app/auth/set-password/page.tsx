
"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "../../../lib/supabase";

export default function SetPasswordPage() {
  const supabase = createClient();
  const router = useRouter();

  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [message, setMessage] = useState("");
  const [saving, setSaving] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage("");

    if (password.length < 8) {
      setMessage("Your password must be at least 8 characters.");
      return;
    }

    if (password !== confirmPassword) {
      setMessage("The passwords do not match.");
      return;
    }

    setSaving(true);

    try {
      const { data: userData, error: userError } =
        await supabase.auth.getUser();

      if (userError || !userData.user) {
        setMessage("Your invitation session is missing or expired. Please open the invitation link again.");
        return;
      }

      const { error } = await supabase.auth.updateUser({
        password,
      });

      if (error) {
        setMessage(error.message);
        return;
      }

      router.replace("/dashboard");
    } catch {
      setMessage("Unable to set your password. Please try again.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <main style={{
      minHeight: "100vh",
      display: "grid",
      placeItems: "center",
      padding: 24,
      background: "#f4f6f8",
      fontFamily: "Inter, system-ui, sans-serif",
    }}>
      <form
        onSubmit={handleSubmit}
        style={{
          width: "100%",
          maxWidth: 430,
          background: "white",
          padding: 32,
          borderRadius: 14,
          border: "1px solid #e1e6eb",
          boxShadow: "0 8px 30px rgba(20,35,50,0.07)",
        }}
      >
        <h1 style={{ marginTop: 0, color: "#17212b" }}>
          Set your password
        </h1>

        <p style={{ color: "#617080", lineHeight: 1.5 }}>
          Welcome to RoofCore. Create a password to access your company workspace.
        </p>

        <label style={{ display: "block", marginTop: 22, marginBottom: 7 }}>
          New password
        </label>
        <input
          required
          type="password"
          minLength={8}
          autoComplete="new-password"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          style={{
            width: "100%",
            boxSizing: "border-box",
            padding: 12,
            border: "1px solid #cbd4dc",
            borderRadius: 8,
          }}
        />

        <label style={{ display: "block", marginTop: 16, marginBottom: 7 }}>
          Confirm password
        </label>
        <input
          required
          type="password"
          minLength={8}
          autoComplete="new-password"
          value={confirmPassword}
          onChange={(event) => setConfirmPassword(event.target.value)}
          style={{
            width: "100%",
            boxSizing: "border-box",
            padding: 12,
            border: "1px solid #cbd4dc",
            borderRadius: 8,
          }}
        />

        {message && (
          <p role="alert" style={{ color: "#a22", marginTop: 16 }}>
            {message}
          </p>
        )}

        <button
          type="submit"
          disabled={saving}
          style={{
            width: "100%",
            marginTop: 22,
            padding: 13,
            border: 0,
            borderRadius: 8,
            background: "#176b4d",
            color: "white",
            fontWeight: 700,
            cursor: saving ? "wait" : "pointer",
          }}
        >
          {saving ? "Saving password..." : "Set password"}
        </button>
      </form>
    </main>
  );
}
