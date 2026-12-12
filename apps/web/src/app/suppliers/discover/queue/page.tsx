
"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { createClient } from "../../../../lib/supabase";
import Sidebar from "../../../../components/Sidebar";

type QueueItem = {
  id: string;
  google_place_id: string;
  status: "pending" | "approved" | "rejected" | "imported";
  created_at: string;
  supplier_id: string | null;
};

type SupplierDetails = {
  queueItem: {
    id: string;
    status: string;
  };
  supplier: {
    placeId: string | null;
    name: string;
    address: string | null;
    website: string | null;
    phone: string | null;
    mapsUrl: string | null;
    businessStatus: string | null;
  };
};

export default function SupplierDiscoveryQueuePage() {
  const supabase = createClient();

  const [queue, setQueue] = useState<QueueItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [selectedSupplier, setSelectedSupplier] =
    useState<SupplierDetails | null>(null);
  const [loadingDetails, setLoadingDetails] = useState(false);

  useEffect(() => {
    async function loadQueue() {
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

      const { data: membership, error: membershipError } = await supabase
        .from("company_memberships")
        .select("company_id")
        .eq("user_id", user.id)
        .eq("active", true)
        .limit(1)
        .maybeSingle();

      if (membershipError || !membership) {
        setError("No active company membership was found.");
        setLoading(false);
        return;
      }

      const { data, error: queueError } = await supabase
        .from("supplier_discovery")
        .select("id, google_place_id, status, created_at, supplier_id")
        .eq("company_id", membership.company_id)
        .order("created_at", { ascending: false });

      if (queueError) {
        setError(queueError.message);
        setLoading(false);
        return;
      }

      setQueue((data ?? []) as QueueItem[]);
      setLoading(false);
    }

    void loadQueue();
  }, []);

  async function openSupplierDetails(item: QueueItem) {
    setLoadingDetails(true);
    setSelectedSupplier(null);
    setError("");

    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();

      if (!session) {
        setError("Please sign in again.");
        return;
      }

      const response = await fetch(
        `/api/suppliers/discover/queue?id=${encodeURIComponent(item.id)}`,
        {
          headers: {
            Authorization: `Bearer ${session.access_token}`,
          },
          cache: "no-store",
        }
      );

      const data = await response.json();

      if (!response.ok) {
        setError(data.error || "Unable to load supplier details.");
        return;
      }

      setSelectedSupplier(data as SupplierDetails);
    } catch {
      setError("Unable to connect to the supplier details service.");
    } finally {
      setLoadingDetails(false);
    }
  }

  async function reviewSupplier(status: "approved" | "rejected") {
    if (!selectedSupplier) return;

    const confirmed = window.confirm(
      status === "approved"
        ? "Approve this supplier for further onboarding?"
        : "Reject this supplier?"
    );

    if (!confirmed) return;

    setError("");

    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();

      if (!session) {
        setError("Please sign in again.");
        return;
      }

      const response = await fetch("/api/suppliers/discover/queue", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${session.access_token}`,
        },
        body: JSON.stringify({
          id: selectedSupplier.queueItem.id,
          status,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        setError(data.error || "Unable to update supplier status.");
        return;
      }

      setQueue((current) =>
        current.map((item) =>
          item.id === selectedSupplier.queueItem.id
            ? { ...item, status }
            : item
        )
      );

      setSelectedSupplier(null);
    } catch {
      setError("Unable to connect to the review service.");
    }
  }

  return (
    <div
      style={{
        display: "flex",
        minHeight: "100vh",
        background: "#f4f7fb",
      }}
    >
      <Sidebar />

      <main style={{ flex: 1, padding: "32px" }}>
        <Link
          href="/suppliers/discover"
          style={{ color: "#2563eb", textDecoration: "none" }}
        >
          ← Back to Discover Suppliers
        </Link>

        <h1 style={{ marginTop: "20px", color: "#172b43" }}>
          Supplier Discovery Queue
        </h1>

        <p style={{ color: "#64748b" }}>
          Review suppliers you have selected for your company.
        </p>

        {loading && <p>Loading discovery queue...</p>}

        {error && <p style={{ color: "#dc2626" }}>{error}</p>}

        {!loading && !error && queue.length === 0 && (
          <p>Your discovery queue is currently empty.</p>
        )}

        {!loading && !error && queue.length > 0 && (
          <div
            style={{
              marginTop: "24px",
              background: "#ffffff",
              borderRadius: "12px",
              border: "1px solid #e2e8f0",
              overflow: "hidden",
            }}
          >
            <div
              style={{
                padding: "20px",
                borderBottom: "1px solid #e2e8f0",
              }}
            >
              <h2
                style={{
                  margin: 0,
                  color: "#172b43",
                  fontSize: "18px",
                }}
              >
                Queued Suppliers ({queue.length})
              </h2>
            </div>

            {queue.map((item) => (
              <div
                key={item.id}
                style={{
                  padding: "18px 20px",
                  borderBottom: "1px solid #e2e8f0",
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  gap: "16px",
                  flexWrap: "wrap",
                }}
              >
                <div>
                  <div style={{ fontWeight: 700, color: "#172b43" }}>
                    Google Place ID
                  </div>

                  <div
                    style={{
                      color: "#64748b",
                      fontSize: "13px",
                      marginTop: "4px",
                    }}
                  >
                    {item.google_place_id}
                  </div>

                  <div
                    style={{
                      color: "#94a3b8",
                      fontSize: "12px",
                      marginTop: "6px",
                    }}
                  >
                    Added {new Date(item.created_at).toLocaleDateString()}
                  </div>
                </div>

                <div
                  style={{
                    padding: "6px 12px",
                    borderRadius: "20px",
                    background:
                      item.status === "approved"
                        ? "#dcfce7"
                        : item.status === "rejected"
                        ? "#fee2e2"
                        : item.status === "imported"
                        ? "#dbeafe"
                        : "#fef3c7",
                    color:
                      item.status === "approved"
                        ? "#166534"
                        : item.status === "rejected"
                        ? "#991b1b"
                        : item.status === "imported"
                        ? "#1e40af"
                        : "#92400e",
                    fontSize: "12px",
                    fontWeight: 700,
                    textTransform: "capitalize",
                  }}
                >
                  {item.status}
                </div>

                <button
                  type="button"
                  onClick={() => openSupplierDetails(item)}
                  style={{
                    padding: "8px 14px",
                    background: "#172b43",
                    color: "#ffffff",
                    border: "none",
                    borderRadius: "7px",
                    cursor: "pointer",
                    fontWeight: 600,
                  }}
                >
                  View Details
                </button>
              </div>
            ))}
          </div>
        )}

        {loadingDetails && (
          <p style={{ marginTop: "24px", color: "#64748b" }}>
            Loading supplier details...
          </p>
        )}

        {selectedSupplier && (
          <div
            style={{
              marginTop: "24px",
              padding: "24px",
              background: "#ffffff",
              border: "1px solid #e2e8f0",
              borderRadius: "12px",
            }}
          >
            <h2 style={{ marginTop: 0, color: "#172b43" }}>
              {selectedSupplier.supplier.name}
            </h2>

            <p style={{ color: "#64748b" }}>
              Review the latest available information before approving this
              supplier.
            </p>

            <div
              style={{
                display: "grid",
                gap: "14px",
                marginTop: "20px",
              }}
            >
              <div>
                <strong>Address</strong>
                <p>{selectedSupplier.supplier.address || "Not available"}</p>
              </div>

              <div>
                <strong>Phone</strong>
                <p>{selectedSupplier.supplier.phone || "Not available"}</p>
              </div>

              <div>
                <strong>Website</strong>
                <p>
                  {selectedSupplier.supplier.website ? (
                    <a
                      href={selectedSupplier.supplier.website}
                      target="_blank"
                      rel="noreferrer"
                    >
                      Visit supplier website
                    </a>
                  ) : (
                    "Not available"
                  )}
                </p>
              </div>

              <div>
                <strong>Google Maps</strong>
                <p>
                  {selectedSupplier.supplier.mapsUrl ? (
                    <a
                      href={selectedSupplier.supplier.mapsUrl}
                      target="_blank"
                      rel="noreferrer"
                    >
                      View location
                    </a>
                  ) : (
                    "Not available"
                  )}
                </p>
              </div>

              <div>
                <strong>Business status</strong>
                <p>
                  {selectedSupplier.supplier.businessStatus || "Unknown"}
                </p>
              </div>

              <div>
                <strong>Review status</strong>
                <p style={{ textTransform: "capitalize" }}>
                  {selectedSupplier.queueItem.status}
                </p>
              </div>
            </div>

            {selectedSupplier.queueItem.status === "pending" && (
              <div
                style={{
                  display: "flex",
                  gap: "12px",
                  marginTop: "24px",
                  flexWrap: "wrap",
                }}
              >
                <button
                  type="button"
                  onClick={() => reviewSupplier("approved")}
                  style={{
                    padding: "11px 20px",
                    background: "#23845d",
                    color: "#ffffff",
                    border: "none",
                    borderRadius: "7px",
                    cursor: "pointer",
                    fontWeight: 600,
                  }}
                >
                  Approve Supplier
                </button>

                <button
                  type="button"
                  onClick={() => reviewSupplier("rejected")}
                  style={{
                    padding: "11px 20px",
                    background: "#dc2626",
                    color: "#ffffff",
                    border: "none",
                    borderRadius: "7px",
                    cursor: "pointer",
                    fontWeight: 600,
                  }}
                >
                  Reject Supplier
                </button>
              </div>
            )}

            <button
              type="button"
              onClick={() => setSelectedSupplier(null)}
              style={{
                marginTop: "16px",
                padding: "10px 16px",
                background: "#e2e8f0",
                color: "#172b43",
                border: "none",
                borderRadius: "7px",
                cursor: "pointer",
              }}
            >
              Close Details
            </button>
          </div>
        )}
      </main>
    </div>
  );
}
