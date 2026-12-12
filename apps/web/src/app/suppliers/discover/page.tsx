
"use client";

import { useState } from "react";
import Link from "next/link";
import Sidebar from "../../../components/Sidebar";
import { createClient } from "../../../lib/supabase";

export default function SupplierDiscoveryPage() {
  const supabase = createClient();

const [results, setResults] = useState<any[]>([]);
const [selectedPlaces, setSelectedPlaces] = useState<string[]>([]);
const [loading, setLoading] = useState(false);
const [importing, setImporting] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");
  const [message, setMessage] = useState("");


async function handleSearch(event: React.FormEvent<HTMLFormElement>) {
  event.preventDefault();

  if (!searchTerm.trim()) {
    setMessage("Enter a supplier name or website to search.");
    return;
  }

  setLoading(true);
  setMessage("");
  setResults([]);
  setSelectedPlaces([]);

  try {
    const {
      data: { session },
    } = await supabase.auth.getSession();

    if (!session) {
      setMessage("Please sign in again to search.");
      return;
    }

    const response = await fetch("/api/suppliers/discover", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${session.access_token}`,
      },
      body: JSON.stringify({ query: searchTerm.trim() }),
    });

    const data = await response.json();

    if (!response.ok) {
      setMessage(data.error || "Supplier search failed.");
      return;
    }

    setResults(data.results ?? []);
    setMessage(
      data.results?.length
        ? `Found ${data.results.length} matching businesses.`
        : "No matching businesses found."
    );
  } catch {
    setMessage("Unable to connect to supplier search.");
  } finally {
    setLoading(false);
  }
}

function togglePlaceSelection(placeId: string) {
  setSelectedPlaces((current) =>
    current.includes(placeId)
      ? current.filter((id) => id !== placeId)
      : [...current, placeId]
  );
}

async function handleImportSelected() {
  const selectedSuppliers = results
    .filter((business) => selectedPlaces.includes(business.placeId))
    .map((business) => ({
      placeId: business.placeId,
      name: business.name,
      address: business.address,
      website: business.website,
      phone: business.phone,
      mapsUrl: business.mapsUrl,
    }));

  if (selectedSuppliers.length === 0) {
    setMessage("Select at least one supplier to import.");
    return;
  }

  setImporting(true);
  setMessage("");

  try {
    const {
      data: { session },
    } = await supabase.auth.getSession();

    if (!session) {
      setMessage("Please sign in again before importing.");
      return;
    }

    const response = await fetch("/api/suppliers/import", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${session.access_token}`,
      },
      body: JSON.stringify({ suppliers: selectedSuppliers }),
    });

    const data = await response.json();

    if (!response.ok) {
      setMessage(data.error || "Supplier import failed.");
      return;
    }

    setMessage(
      `${data.message}${
        data.skipped?.length
          ? ` ${data.skipped.length} supplier(s) were skipped.`
          : ""
      }`
    );

    setSelectedPlaces([]);
  } catch {
    setMessage("Unable to connect to the supplier import service.");
  } finally {
    setImporting(false);
  }
}


  return (
    <div style={styles.layout}>
      <Sidebar />

      <main style={styles.main}>
<div
  style={{
    ...styles.topBar,
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    gap: "20px",
    flexWrap: "wrap",
  }}
>
  <div>
    <Link href="/suppliers" style={styles.backLink}>
      ← Back to Suppliers
    </Link>
    <h1 style={styles.title}>Supplier Discovery</h1>
    <p style={styles.subtitle}>
      Find suppliers, discover their branches and review information
      before importing it into RoofCore.
    </p>
  </div>

  <Link
    href="/suppliers/discover/queue"
    style={{
      display: "inline-block",
      background: "#172b43",
      color: "#ffffff",
      textDecoration: "none",
      padding: "12px 18px",
      borderRadius: "8px",
      fontSize: "13px",
      fontWeight: 600,
    }}
  >
    View Discovery Queue →
  </Link>
</div>

        <section style={styles.card}>
          <h2 style={styles.sectionTitle}>Search for a supplier</h2>
          <p style={styles.description}>
            Search by company name, business website or supplier location.
            RoofCore will display discovered information for your approval.
          </p>

          <form onSubmit={handleSearch} style={styles.searchForm}>
            <input
              type="text"
              value={searchTerm}
              onChange={(event) => setSearchTerm(event.target.value)}
              placeholder="Example: ABC Roofing Supplies"
              style={styles.searchInput}
            />
            <button type="submit" style={styles.button}>
              Search online
            </button>
          </form>

          {message && (
            <p style={styles.message}>{message}</p>
          )}
        </section>

{results.length > 0 && (
  <section style={styles.card}>
    <h2 style={styles.sectionTitle}>
      Discovered businesses ({results.length})
    </h2>

    <p style={styles.description}>
      Review these businesses before deciding which ones to import.
      Nothing is saved to your supplier records yet.
    </p>

    <div style={{ display: "grid", gap: "16px" }}>
      <p style={{ marginBottom: "16px", color: "#64748b" }}>
  {selectedPlaces.length} of {results.length} suppliers selected
</p>
<button
  type="button"
  onClick={handleImportSelected}
  disabled={selectedPlaces.length === 0 || importing}
  style={{
    padding: "12px 20px",
    background: selectedPlaces.length === 0 ? "#94a3b8" : "#2563eb",
    color: "#ffffff",
    border: "none",
    borderRadius: "8px",
    cursor: selectedPlaces.length === 0 ? "not-allowed" : "pointer",
    fontWeight: 600,
    marginBottom: "16px",
  }}
>
  {importing ? "Importing..." : `Import Selected Suppliers (${selectedPlaces.length})`}
</button>
      {results.map((business) => (
        <div
          key={business.placeId}
          style={{
            border: "1px solid #e2e8f0",
            borderRadius: "10px",
            padding: "18px",
          }}
        >
          <h3 style={{ margin: "0 0 10px", fontSize: "17px" }}>
            <label style={{ display: "flex", alignItems: "center", gap: "8px" }}>
  <input
    type="checkbox"
    checked={selectedPlaces.includes(business.placeId)}
    onChange={() => togglePlaceSelection(business.placeId)}
  />
  Select this supplier
</label>
            {business.name}
          </h3>

          <p style={{ margin: "6px 0", color: "#64748b", fontSize: "14px" }}>
            <strong>Address:</strong>{" "}
            {business.address || "Not listed"}
          </p>

          <p style={{ margin: "6px 0", color: "#64748b", fontSize: "14px" }}>
            <strong>Phone:</strong>{" "}
            {business.phone || "Not listed"}
          </p>

          <p style={{ margin: "6px 0", color: "#64748b", fontSize: "14px" }}>
            <strong>Website:</strong>{" "}
            {business.website ? (
              <a href={business.website} target="_blank" rel="noopener noreferrer">
                Visit website
              </a>
            ) : (
              "Not listed"
            )}
          </p>

          <p style={{ margin: "6px 0", color: "#64748b", fontSize: "14px" }}>
            <strong>Status:</strong>{" "}
            {business.businessStatus || "Not available"}
          </p>

          {business.mapsUrl && (
            <a
              href={business.mapsUrl}
              target="_blank"
              rel="noopener noreferrer"
              style={{ fontSize: "14px" }}
            >
              View on Google Maps
            </a>
          )}
        </div>
      ))}
    </div>
  </section>
)}


        <section style={styles.card}>
          <h2 style={styles.sectionTitle}>How supplier discovery works</h2>

          <div style={styles.steps}>
            <div style={styles.step}>
              <span style={styles.stepNumber}>1</span>
              <div>
                <strong>Discover</strong>
                <p>Find suppliers and their publicly listed locations.</p>
              </div>
            </div>

            <div style={styles.step}>
              <span style={styles.stepNumber}>2</span>
              <div>
                <strong>Review</strong>
                <p>Inspect company details, branches, contacts and sources.</p>
              </div>
            </div>

            <div style={styles.step}>
              <span style={styles.stepNumber}>3</span>
              <div>
                <strong>Approve</strong>
                <p>Select the information you want to import.</p>
              </div>
            </div>

            <div style={styles.step}>
              <span style={styles.stepNumber}>4</span>
              <div>
                <strong>Connect</strong>
                <p>Link websites, brochures and product catalogues for updates.</p>
              </div>
            </div>
          </div>
        </section>

        <section style={styles.notice}>
          <strong>Import protection</strong>
          <p>
            Discovered information will never be added automatically.
            Your company must review and approve information before it is
            saved to its supplier records.
          </p>
        </section>
      </main>
    </div>
  );
}

const styles: Record<string, React.CSSProperties> = {
  layout: {
    display: "flex",
    minHeight: "100vh",
    background: "#f5f7fb",
  },
  main: {
    flex: 1,
    minWidth: 0,
    padding: "32px",
    color: "#172033",
  },
  topBar: {
    marginBottom: "28px",
  },
  backLink: {
    display: "inline-block",
    color: "#52637a",
    textDecoration: "none",
    marginBottom: "14px",
    fontSize: "14px",
  },
  title: {
    fontSize: "28px",
    fontWeight: 700,
    margin: "0 0 8px",
  },
  subtitle: {
    color: "#64748b",
    margin: 0,
    lineHeight: 1.6,
  },
  card: {
    background: "#ffffff",
    border: "1px solid #e2e8f0",
    borderRadius: "12px",
    padding: "24px",
    marginBottom: "20px",
  },
  sectionTitle: {
    fontSize: "19px",
    fontWeight: 700,
    margin: "0 0 10px",
  },
  description: {
    color: "#64748b",
    fontSize: "14px",
    lineHeight: 1.6,
    marginBottom: "20px",
  },
  searchForm: {
    display: "flex",
    gap: "12px",
    flexWrap: "wrap",
  },
  searchInput: {
    flex: "1 1 260px",
    minWidth: 0,
    padding: "13px 15px",
    border: "1px solid #cbd5e1",
    borderRadius: "8px",
    fontSize: "15px",
  },
  button: {
    background: "#1d4ed8",
    color: "#ffffff",
    border: "none",
    borderRadius: "8px",
    padding: "13px 22px",
    fontSize: "14px",
    fontWeight: 600,
    cursor: "pointer",
  },
  message: {
    marginTop: "16px",
    color: "#475569",
    fontSize: "14px",
  },
  steps: {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fit, minmax(210px, 1fr))",
    gap: "20px",
    marginTop: "22px",
  },
  step: {
    display: "flex",
    alignItems: "flex-start",
    gap: "12px",
  },
  stepNumber: {
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
    width: "30px",
    height: "30px",
    borderRadius: "50%",
    background: "#dbeafe",
    color: "#1d4ed8",
    fontWeight: 700,
  },
  notice: {
    background: "#eff6ff",
    border: "1px solid #bfdbfe",
    borderRadius: "10px",
    padding: "18px 22px",
    color: "#1e40af",
  },
};
