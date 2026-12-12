
"use client";

import { Fragment, useEffect, useState } from "react";
import Link from "next/link";
import { createClient } from "../../lib/supabase";
import Sidebar from "../../components/Sidebar";

type Supplier = {
  id: string;
  google_place_id: string | null;
  supplier_number: string;
  name: string;
  supplier_type: string;
  website: string | null;
  email: string | null;
  phone: string | null;
  address: Record<string, string>;
  notes: string | null;
  is_preferred: boolean;
  active: boolean;
};

type GoogleDetails = {
  displayName?: { text?: string };
  formattedAddress?: string;
  nationalPhoneNumber?: string;
  websiteUri?: string;
  businessStatus?: string;
  currentOpeningHours?: {
    openNow?: boolean;
    weekdayDescriptions?: string[];
  };
  regularOpeningHours?: {
    weekdayDescriptions?: string[];
  };
};

const emptyForm = {
  name: "",
  supplier_type: "General",
  website: "",
  email: "",
  phone: "",
  address_line: "",
  city: "",
  state: "",
  postal_code: "",
  country: "",
  notes: "",
  is_preferred: false,
};

export default function SuppliersPage() {
  const supabase = createClient();

  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [googleDetails, setGoogleDetails] = useState<
    Record<string, GoogleDetails>
  >({});
  const [loadingGoogleDetails, setLoadingGoogleDetails] = useState<string | null>(null);

  const [expandedBranches, setExpandedBranches] = useState<string[]>([]);
  const [supplierBranches, setSupplierBranches] = useState<Record<string, any[]>>({});
  const [loadingBranches, setLoadingBranches] = useState<string | null>(null);

  const [expandedContacts, setExpandedContacts] = useState<string[]>([]);
  const [supplierContacts, setSupplierContacts] = useState<Record<string, any[]>>({});
  const [loadingContacts, setLoadingContacts] = useState<string | null>(null);

  const [expandedHours, setExpandedHours] = useState<string[]>([]);

  const [companyId, setCompanyId] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("all");
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [form, setForm] = useState(emptyForm);

  useEffect(() => {
    async function initialize() {
      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (!user) {
        window.location.href = "/auth";
        return;
      }

      const { data: memberships, error: membershipError } = await supabase
        .from("company_memberships")
        .select("company_id")
        .eq("user_id", user.id)
        .eq("active", true);

      if (membershipError || !memberships || memberships.length === 0) {
        setError(
          membershipError?.message ??
            "You do not have an active company membership."
        );
        setLoading(false);
        return;
      }

      const activeCompanyId = memberships[0].company_id;
      setCompanyId(activeCompanyId);

      await loadSuppliers(activeCompanyId);
    }

    void initialize();
  }, []);

  async function loadSuppliers(activeCompanyId: string) {
    const { data, error: supplierError } = await supabase
      .from("suppliers")
      .select("*")
      .eq("company_id", activeCompanyId)
      .order("name", { ascending: true });

    if (supplierError) {
      setError(supplierError.message);
    } else {
      setSuppliers((data ?? []) as Supplier[]);
    }

    setLoading(false);
  }

  async function loadGoogleDetails(supplierId: string) {
    if (googleDetails[supplierId]) return;

    setLoadingGoogleDetails(supplierId);

    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();

      if (!session?.access_token) {
        setError("Your session has expired. Please sign in again.");
        return;
      }

      const response = await fetch(
        `/api/suppliers/google-details?id=${encodeURIComponent(supplierId)}`,
        {
          headers: {
            Authorization: `Bearer ${session.access_token}`,
          },
          cache: "no-store",
        }
      );

      const result = await response.json();

      if (!response.ok) {
        setError(result.error || "Unable to load Google supplier details.");
        return;
      }

      setGoogleDetails((current) => ({
        ...current,
        [supplierId]: result.google,
      }));
    } catch (error) {
      console.error("Google supplier details error:", error);
      setError("Unable to load live supplier information.");
    } finally {
      setLoadingGoogleDetails(null);
    }
  }

  async function toggleBranches(supplierId: string) {
    if (expandedBranches.includes(supplierId)) {
      setExpandedBranches((current) =>
        current.filter((id) => id !== supplierId)
      );
      return;
    }

    setExpandedBranches((current) => [...current, supplierId]);

    if (supplierBranches[supplierId]) return;

    setLoadingBranches(supplierId);

    const { data, error: branchError } = await supabase
      .from("supplier_branches")
      .select("*")
      .eq("company_id", companyId)
      .eq("supplier_id", supplierId)
      .order("is_primary", { ascending: false })
      .order("branch_name", { ascending: true });

    if (branchError) {
      setError(branchError.message);
    } else {
      setSupplierBranches((current) => ({
        ...current,
        [supplierId]: data ?? [],
      }));
    }

    setLoadingBranches(null);
  }

  async function toggleContacts(supplierId: string) {
    if (expandedContacts.includes(supplierId)) {
      setExpandedContacts((current) =>
        current.filter((id) => id !== supplierId)
      );
      return;
    }

    setExpandedContacts((current) => [...current, supplierId]);

    if (supplierContacts[supplierId]) return;

    setLoadingContacts(supplierId);

    const { data, error: contactError } = await supabase
      .from("supplier_contacts")
      .select("*")
      .eq("company_id", companyId)
      .eq("supplier_id", supplierId)
      .eq("active", true)
      .order("is_primary", { ascending: false })
      .order("full_name", { ascending: true });

    if (contactError) {
      setError(contactError.message);
    } else {
      setSupplierContacts((current) => ({
        ...current,
        [supplierId]: data ?? [],
      }));
    }

    setLoadingContacts(null);
  }

  async function toggleHours(supplierId: string) {
    if (expandedHours.includes(supplierId)) {
      setExpandedHours((current) =>
        current.filter((id) => id !== supplierId)
      );
      return;
    }

    setExpandedHours((current) => [...current, supplierId]);

    if (!googleDetails[supplierId]) {
      await loadGoogleDetails(supplierId);
    }
  }

  async function addSupplier(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!companyId) return;

    setSaving(true);
    setError("");
    setSuccess("");

    const supplierNumber = "SUP-" + Date.now().toString().slice(-6);

    const address = {
      address_line: form.address_line,
      city: form.city,
      state: form.state,
      postal_code: form.postal_code,
      country: form.country,
    };

    const { error: insertError } = await supabase
      .from("suppliers")
      .insert({
        company_id: companyId,
        supplier_number: supplierNumber,
        name: form.name.trim(),
        supplier_type: form.supplier_type,
        website: form.website.trim() || null,
        email: form.email.trim() || null,
        phone: form.phone.trim() || null,
        address,
        notes: form.notes.trim() || null,
        is_preferred: form.is_preferred,
      });

    if (insertError) {
      setError(insertError.message);
      setSaving(false);
      return;
    }

    setForm(emptyForm);
    setShowForm(false);
    setSuccess("Supplier added successfully.");

    await loadSuppliers(companyId);
    setSaving(false);
  }

  async function togglePreferred(supplier: Supplier) {
    const { error: updateError } = await supabase
      .from("suppliers")
      .update({ is_preferred: !supplier.is_preferred })
      .eq("id", supplier.id)
      .eq("company_id", companyId);

    if (updateError) {
      setError(updateError.message);
      return;
    }

    await loadSuppliers(companyId);
  }

  async function toggleActive(supplier: Supplier) {
    const { error: updateError } = await supabase
      .from("suppliers")
      .update({ active: !supplier.active })
      .eq("id", supplier.id)
      .eq("company_id", companyId);

    if (updateError) {
      setError(updateError.message);
      return;
    }

    await loadSuppliers(companyId);
  }

  const filteredSuppliers = suppliers.filter((supplier) => {
    const matchesSearch = [
      supplier.name,
      supplier.supplier_number,
      supplier.supplier_type,
      supplier.email ?? "",
      supplier.phone ?? "",
    ]
      .join(" ")
      .toLowerCase()
      .includes(search.toLowerCase());

    const matchesFilter =
      filter === "all" ||
      (filter === "preferred" && supplier.is_preferred) ||
      (filter === "active" && supplier.active) ||
      (filter === "inactive" && !supplier.active);

    return matchesSearch && matchesFilter;
  });

  const activeCount = suppliers.filter((s) => s.active).length;
  const preferredCount = suppliers.filter((s) => s.is_preferred).length;

  return (
    <div style={styles.app}>
      <Sidebar />

      <main style={styles.main}>
        <div style={styles.header}>
          <div>
            <div style={styles.breadcrumb}>
              WORKSPACE / SUPPLIER MANAGEMENT
            </div>
            <h1 style={styles.title}>Suppliers</h1>
            <p style={styles.subtitle}>
              Manage your roofing suppliers, branches and purchasing
              relationships.
            </p>
          </div>

          <div style={{ display: "flex", gap: "12px", alignItems: "center" }}>
            <Link
              href="/suppliers/discover"
              style={{
                ...styles.secondaryButton,
                textDecoration: "none",
                display: "inline-flex",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              Discover suppliers
            </Link>

            <button
              style={styles.primaryButton}
              onClick={() => {
                setShowForm(!showForm);
                setError("");
                setSuccess("");
              }}
            >
              {showForm ? "Close form" : "+ Add supplier"}
            </button>
          </div>
        </div>

        <div style={styles.stats}>
          <div style={styles.statCard}>
            <div style={styles.statLabel}>TOTAL SUPPLIERS</div>
            <div style={styles.statValue}>{suppliers.length}</div>
          </div>
          <div style={styles.statCard}>
            <div style={styles.statLabel}>ACTIVE SUPPLIERS</div>
            <div style={styles.statValue}>{activeCount}</div>
          </div>
          <div style={styles.statCard}>
            <div style={styles.statLabel}>PREFERRED SUPPLIERS</div>
            <div style={styles.statValue}>{preferredCount}</div>
          </div>
        </div>

        {error && <div style={styles.error}>{error}</div>}
        {success && <div style={styles.success}>{success}</div>}

        {showForm && (
          <form onSubmit={addSupplier} style={styles.formCard}>
            <h2 style={styles.sectionTitle}>Add a new supplier</h2>

            <div style={styles.formGrid}>
              <label style={styles.field}>
                Supplier name *
                <input
                  required
                  value={form.name}
                  onChange={(e) =>
                    setForm({ ...form, name: e.target.value })
                  }
                  style={styles.input}
                  placeholder="Example: ABC Roofing Supply"
                />
              </label>

              <label style={styles.field}>
                Supplier type
                <select
                  value={form.supplier_type}
                  onChange={(e) =>
                    setForm({ ...form, supplier_type: e.target.value })
                  }
                  style={styles.input}
                >
                  <option>General</option>
                  <option>Roofing Materials</option>
                  <option>Metal & Sheet</option>
                  <option>Insulation</option>
                  <option>Timber & Lumber</option>
                  <option>Tools & Equipment</option>
                  <option>Safety Equipment</option>
                  <option>Building Supplies</option>
                  <option>Specialty Contractor</option>
                  <option>Other</option>
                </select>
              </label>

              <label style={styles.field}>
                Email
                <input
                  type="email"
                  value={form.email}
                  onChange={(e) =>
                    setForm({ ...form, email: e.target.value })
                  }
                  style={styles.input}
                  placeholder="sales@supplier.com"
                />
              </label>

              <label style={styles.field}>
                Phone
                <input
                  value={form.phone}
                  onChange={(e) =>
                    setForm({ ...form, phone: e.target.value })
                  }
                  style={styles.input}
                  placeholder="Phone number"
                />
              </label>

              <label style={styles.field}>
                Website
                <input
                  value={form.website}
                  onChange={(e) =>
                    setForm({ ...form, website: e.target.value })
                  }
                  style={styles.input}
                  placeholder="https://www.supplier.com"
                />
              </label>

              <label style={styles.field}>
                Street address
                <input
                  value={form.address_line}
                  onChange={(e) =>
                    setForm({ ...form, address_line: e.target.value })
                  }
                  style={styles.input}
                />
              </label>

              <label style={styles.field}>
                City
                <input
                  value={form.city}
                  onChange={(e) =>
                    setForm({ ...form, city: e.target.value })
                  }
                  style={styles.input}
                />
              </label>

              <label style={styles.field}>
                State / Province
                <input
                  value={form.state}
                  onChange={(e) =>
                    setForm({ ...form, state: e.target.value })
                  }
                  style={styles.input}
                />
              </label>

              <label style={styles.field}>
                Postal code
                <input
                  value={form.postal_code}
                  onChange={(e) =>
                    setForm({ ...form, postal_code: e.target.value })
                  }
                  style={styles.input}
                />
              </label>

              <label style={styles.field}>
                Country
                <input
                  value={form.country}
                  onChange={(e) =>
                    setForm({ ...form, country: e.target.value })
                  }
                  style={styles.input}
                />
              </label>
            </div>

            <label style={styles.field}>
              Notes
              <textarea
                value={form.notes}
                onChange={(e) =>
                  setForm({ ...form, notes: e.target.value })
                }
                style={styles.textarea}
                placeholder="Account details, delivery information or other notes..."
              />
            </label>

            <label style={styles.checkboxLabel}>
              <input
                type="checkbox"
                checked={form.is_preferred}
                onChange={(e) =>
                  setForm({ ...form, is_preferred: e.target.checked })
                }
              />
              Mark as preferred supplier
            </label>

            <div style={styles.formActions}>
              <button
                type="button"
                style={styles.secondaryButton}
                onClick={() => setShowForm(false)}
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                style={styles.primaryButton}
              >
                {saving ? "Saving..." : "Save supplier"}
              </button>
            </div>
          </form>
        )}

        <section style={styles.directory}>
          <div style={styles.directoryHeader}>
            <div>
              <h2 style={styles.sectionTitle}>Supplier directory</h2>
              <p style={styles.muted}>
                {filteredSuppliers.length} supplier
                {filteredSuppliers.length === 1 ? "" : "s"} found
              </p>
            </div>
          </div>

          <div style={styles.filters}>
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search suppliers..."
              style={styles.search}
            />

            <select
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
              style={styles.filterSelect}
            >
              <option value="all">All suppliers</option>
              <option value="active">Active</option>
              <option value="preferred">Preferred</option>
              <option value="inactive">Inactive</option>
            </select>
          </div>

          {loading ? (
            <div style={styles.empty}>Loading suppliers...</div>
          ) : filteredSuppliers.length === 0 ? (
            <div style={styles.empty}>
              <div style={styles.emptyIcon}>▤</div>
              <h3>No suppliers found</h3>
              <p>
                Add your first supplier to start building your supplier
                directory.
              </p>
              <button
                style={styles.primaryButton}
                onClick={() => setShowForm(true)}
              >
                + Add your first supplier
              </button>
            </div>
          ) : (
            <div style={styles.tableWrap}>
              <table style={styles.table}>
                <thead>
                  <tr>
                    <th style={styles.th}>SUPPLIER</th>
                    <th style={styles.th}>TYPE</th>
                    <th style={styles.th}>EMAIL / PHONE</th>
                    <th style={styles.th}>BRANCHES</th>
                    <th style={styles.th}>CONTACTS</th>
                    <th style={styles.th}>HOURS</th>
                    <th style={styles.th}>STATUS</th>
                    <th style={styles.th}>PREFERRED</th>
                    <th style={styles.th}>ACTIONS</th>
                  </tr>
                </thead>

                <tbody>
                  {filteredSuppliers.map((supplier) => {
                    const details = googleDetails[supplier.id];

                    const openingDays =
                      details?.regularOpeningHours?.weekdayDescriptions ??
                      details?.currentOpeningHours?.weekdayDescriptions ??
                      [];

                    return (
                      <Fragment key={supplier.id}>
                        <tr>
                          <td style={styles.td}>
                            <Link
                              href={`/suppliers/${supplier.id}`}
                              style={{
                                ...styles.supplierName,
                                textDecoration: "none",
                                cursor: "pointer",
                              }}
                            >
                              {details?.displayName?.text || supplier.name}
                            </Link>

                            <div style={styles.supplierNumber}>
                              {supplier.supplier_number}
                            </div>

                            {supplier.google_place_id && (
                              <div style={{ marginTop: "8px" }}>
                                {loadingGoogleDetails === supplier.id ? (
                                  <span style={styles.muted}>
                                    Loading live information...
                                  </span>
                                ) : details ? (
                                  <div
                                    style={{
                                      fontSize: "12px",
                                      color: "#64748b",
                                      lineHeight: 1.7,
                                    }}
                                  >
                                    <div>{details.formattedAddress || ""}</div>
                                    <div>
                                      {details.nationalPhoneNumber || ""}
                                    </div>

                                    {details.websiteUri && (
                                      <a
                                        href={details.websiteUri}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        style={{ color: "#2563eb" }}
                                      >
                                        Website
                                      </a>
                                    )}
                                  </div>
                                ) : (
                                  <button
                                    type="button"
                                    style={styles.textButton}
                                    onClick={() =>
                                      void loadGoogleDetails(supplier.id)
                                    }
                                  >
                                    Load live Google information
                                  </button>
                                )}
                              </div>
                            )}
                          </td>

                          <td style={styles.td}>{supplier.supplier_type}</td>

                          <td style={styles.td}>
                            <div>{supplier.email || "—"}</div>
                            <div style={styles.muted}>
                              {supplier.phone || ""}
                            </div>
                          </td>

                          <td style={styles.td}>
                            <button
                              type="button"
                              style={styles.textButton}
                              onClick={() =>
                                void toggleBranches(supplier.id)
                              }
                            >
                              {expandedBranches.includes(supplier.id)
                                ? "Hide branches ▲"
                                : `Branches (${supplierBranches[supplier.id]?.length ?? "..."}) ▼`}
                            </button>
                          </td>

                          <td style={styles.td}>
                            <button
                              type="button"
                              style={styles.textButton}
                              onClick={() =>
                                void toggleContacts(supplier.id)
                              }
                            >
                              {expandedContacts.includes(supplier.id)
                                ? "Hide contacts ▲"
                                : `Contacts (${supplierContacts[supplier.id]?.length ?? "..."}) ▼`}
                            </button>
                          </td>

                          <td style={styles.td}>
                            <button
                              type="button"
                              style={styles.textButton}
                              disabled={!supplier.google_place_id}
                              onClick={() =>
                                void toggleHours(supplier.id)
                              }
                            >
                              {expandedHours.includes(supplier.id)
                                ? "Hide hours ▲"
                                : "Hours ▼"}
                            </button>
                          </td>

                          <td style={styles.td}>
                            <span
                              style={{
                                ...styles.status,
                                ...(supplier.active
                                  ? styles.activeStatus
                                  : styles.inactiveStatus),
                              }}
                            >
                              {supplier.active ? "Active" : "Inactive"}
                            </span>
                          </td>

                          <td style={styles.td}>
                            <button
                              style={styles.textButton}
                              onClick={() =>
                                void togglePreferred(supplier)
                              }
                            >
                              {supplier.is_preferred
                                ? "★ Preferred"
                                : "☆ Mark preferred"}
                            </button>
                          </td>

                          <td style={styles.td}>
                            <button
                              style={styles.textButton}
                              onClick={() =>
                                void toggleActive(supplier)
                              }
                            >
                              {supplier.active ? "Deactivate" : "Activate"}
                            </button>
                          </td>
                        </tr>

                        {expandedBranches.includes(supplier.id) && (
                          <tr>
                            <td colSpan={9} style={styles.expandedCell}>
                              {loadingBranches === supplier.id ? (
                                <p style={styles.expandedMuted}>
                                  Loading branches...
                                </p>
                              ) : (supplierBranches[supplier.id] ?? [])
                                  .length === 0 ? (
                                <p style={styles.expandedMuted}>
                                  No branches have been added for this
                                  supplier yet.
                                </p>
                              ) : (
                                <div style={styles.expandedList}>
                                  {(supplierBranches[supplier.id] ?? []).map(
                                    (branch) => (
                                      <div
                                        key={branch.id}
                                        style={styles.detailCard}
                                      >
                                        <strong style={styles.detailTitle}>
                                          {branch.branch_name}
                                        </strong>

                                        {branch.is_primary && (
                                          <span
                                            style={{
                                              color: "#23845d",
                                              marginLeft: "10px",
                                            }}
                                          >
                                            Primary branch
                                          </span>
                                        )}

                                        <div style={styles.detailText}>
                                          {branch.branch_number ||
                                            "No branch number"}
                                        </div>

                                        <div style={styles.detailText}>
                                          {branch.address?.city || ""}
                                          {branch.address?.country
                                            ? `, ${branch.address.country}`
                                            : ""}
                                        </div>

                                        <div style={styles.detailText}>
                                          {branch.email || ""}
                                          {branch.phone
                                            ? ` · ${branch.phone}`
                                            : ""}
                                        </div>
                                      </div>
                                    )
                                  )}
                                </div>
                              )}
                            </td>
                          </tr>
                        )}

                        {expandedContacts.includes(supplier.id) && (
                          <tr>
                            <td colSpan={9} style={styles.expandedCell}>
                              {loadingContacts === supplier.id ? (
                                <p style={styles.expandedMuted}>
                                  Loading contacts...
                                </p>
                              ) : (supplierContacts[supplier.id] ?? [])
                                  .length === 0 ? (
                                <p style={styles.expandedMuted}>
                                  No contacts have been added for this
                                  supplier yet.
                                </p>
                              ) : (
                                <div style={styles.expandedList}>
                                  {(supplierContacts[supplier.id] ?? []).map(
                                    (contact) => (
                                      <div
                                        key={contact.id}
                                        style={styles.detailCard}
                                      >
                                        <strong style={styles.detailTitle}>
                                          {contact.full_name}
                                        </strong>

                                        {contact.is_primary && (
                                          <span
                                            style={{
                                              color: "#23845d",
                                              marginLeft: "10px",
                                            }}
                                          >
                                            Primary contact
                                          </span>
                                        )}

                                        <div style={styles.detailText}>
                                          {contact.job_title ||
                                            "No job title"}
                                        </div>

                                        <div style={styles.detailText}>
                                          {contact.email || "No email"}
                                        </div>

                                        <div style={styles.detailText}>
                                          {contact.phone || ""}
                                          {contact.mobile
                                            ? ` · ${contact.mobile}`
                                            : ""}
                                        </div>
                                      </div>
                                    )
                                  )}
                                </div>
                              )}
                            </td>
                          </tr>
                        )}

                        {expandedHours.includes(supplier.id) && (
                          <tr>
                            <td colSpan={9} style={styles.expandedCell}>
                              {loadingGoogleDetails === supplier.id ? (
                                <p style={styles.expandedMuted}>
                                  Loading opening hours...
                                </p>
                              ) : !details ? (
                                <p style={styles.expandedMuted}>
                                  Unable to load opening hours.
                                </p>
                              ) : (
                                <div style={styles.detailCard}>
                                  <strong style={styles.detailTitle}>
                                    Opening hours
                                  </strong>

                                  <div
                                    style={{
                                      marginTop: "8px",
                                      marginBottom: "12px",
                                      fontWeight: 700,
                                      color:
                                        details.currentOpeningHours?.openNow ===
                                        true
                                          ? "#23845d"
                                          : details.currentOpeningHours
                                                ?.openNow === false
                                            ? "#c24141"
                                            : "#8795a5",
                                    }}
                                  >
                                    {details.currentOpeningHours?.openNow ===
                                    true
                                      ? "Currently Open"
                                      : details.currentOpeningHours?.openNow ===
                                          false
                                        ? "Currently Closed"
                                        : "Current status unavailable"}
                                  </div>

                                  {openingDays.length > 0 ? (
                                    <div style={styles.hoursList}>
                                      {openingDays.map((day, index) => (
                                        <div
                                          key={index}
                                          style={styles.detailText}
                                        >
                                          {day}
                                        </div>
                                      ))}
                                    </div>
                                  ) : (
                                    <p style={styles.expandedMuted}>
                                      Opening hours have not been provided by
                                      Google.
                                    </p>
                                  )}
                                </div>
                              )}
                            </td>
                          </tr>
                        )}
                      </Fragment>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <div style={styles.footerNote}>
          Supplier information is private to your roofing company.
        </div>
      </main>
    </div>
  );
}

const styles: { [key: string]: React.CSSProperties } = {
  app: {
    display: "flex",
    minHeight: "100vh",
    background: "#f4f7fb",
    color: "#24364b",
  },
  main: {
    flex: 1,
    minWidth: 0,
    padding: "35px 40px",
  },
  header: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    gap: 20,
    marginBottom: 28,
    flexWrap: "wrap",
  },
  breadcrumb: {
    color: "#7c8da1",
    fontSize: 10,
    fontWeight: 700,
    letterSpacing: 1.4,
    marginBottom: 10,
  },
  title: {
    fontSize: 29,
    margin: 0,
    color: "#172b43",
  },
  subtitle: {
    color: "#78889a",
    fontSize: 13,
    marginTop: 8,
  },
  primaryButton: {
    background: "#23845d",
    color: "#fff",
    border: "none",
    borderRadius: 7,
    padding: "12px 18px",
    fontSize: 12,
    fontWeight: 700,
    cursor: "pointer",
  },
  secondaryButton: {
    background: "#fff",
    color: "#52647a",
    border: "1px solid #dce4ec",
    borderRadius: 7,
    padding: "11px 17px",
    cursor: "pointer",
  },
  stats: {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))",
    gap: 16,
    marginBottom: 25,
  },
  statCard: {
    background: "#fff",
    padding: 21,
    borderRadius: 10,
    border: "1px solid #e6ecf2",
  },
  statLabel: {
    fontSize: 10,
    color: "#8493a5",
    fontWeight: 700,
    letterSpacing: 1,
  },
  statValue: {
    fontSize: 29,
    fontWeight: 800,
    color: "#172b43",
    marginTop: 9,
  },
  formCard: {
    background: "#fff",
    padding: 25,
    borderRadius: 10,
    border: "1px solid #e1e8ef",
    marginBottom: 25,
  },
  sectionTitle: {
    margin: 0,
    color: "#172b43",
    fontSize: 17,
  },
  formGrid: {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))",
    gap: 17,
    marginTop: 22,
    marginBottom: 18,
  },
  field: {
    display: "grid",
    gap: 7,
    color: "#52647a",
    fontSize: 12,
    fontWeight: 600,
    marginBottom: 15,
  },
  input: {
    width: "100%",
    boxSizing: "border-box",
    padding: "11px 12px",
    border: "1px solid #dce4ec",
    borderRadius: 6,
    fontSize: 13,
    color: "#24364b",
    background: "#fff",
  },
  textarea: {
    width: "100%",
    minHeight: 75,
    boxSizing: "border-box",
    padding: 12,
    border: "1px solid #dce4ec",
    borderRadius: 6,
    fontSize: 13,
    resize: "vertical",
  },
  checkboxLabel: {
    display: "flex",
    alignItems: "center",
    gap: 9,
    fontSize: 12,
    color: "#52647a",
    marginBottom: 20,
  },
  formActions: {
    display: "flex",
    justifyContent: "flex-end",
    gap: 10,
    borderTop: "1px solid #edf1f5",
    paddingTop: 18,
  },
  directory: {
    background: "#fff",
    border: "1px solid #e6ecf2",
    borderRadius: 10,
    padding: 24,
  },
  directoryHeader: {
    display: "flex",
    justifyContent: "space-between",
    marginBottom: 20,
  },
  muted: {
    color: "#8795a5",
    fontSize: 11,
    marginTop: 6,
  },
  filters: {
    display: "flex",
    gap: 12,
    marginBottom: 20,
    flexWrap: "wrap",
  },
  search: {
    flex: 1,
    minWidth: 200,
    padding: "11px 13px",
    border: "1px solid #dce4ec",
    borderRadius: 6,
    fontSize: 12,
  },
  filterSelect: {
    padding: "10px 13px",
    border: "1px solid #dce4ec",
    borderRadius: 6,
    background: "#fff",
    color: "#52647a",
  },
  tableWrap: {
    overflowX: "auto",
  },
  table: {
    width: "100%",
    borderCollapse: "collapse",
    textAlign: "left",
    fontSize: 12,
  },
  th: {
    padding: "13px 12px",
    color: "#8795a5",
    fontSize: 9,
    letterSpacing: 1,
    borderBottom: "1px solid #e9eef3",
    whiteSpace: "nowrap",
  },
  td: {
    padding: "15px 12px",
    borderBottom: "1px solid #edf1f5",
    color: "#52647a",
    verticalAlign: "middle",
  },
  supplierName: {
    color: "#172b43",
    fontWeight: 700,
    fontSize: 13,
  },
  supplierNumber: {
    color: "#94a1af",
    fontSize: 10,
    marginTop: 4,
  },
  status: {
    display: "inline-block",
    padding: "5px 9px",
    borderRadius: 20,
    fontSize: 10,
    fontWeight: 700,
  },
  activeStatus: {
    background: "#e5f5ed",
    color: "#23845d",
  },
  inactiveStatus: {
    background: "#f0f1f3",
    color: "#758292",
  },
  textButton: {
    border: "none",
    background: "transparent",
    color: "#23845d",
    fontSize: 11,
    fontWeight: 700,
    cursor: "pointer",
    whiteSpace: "nowrap",
  },
  expandedCell: {
    padding: "18px 24px",
    background: "#f8fafc",
    borderBottom: "1px solid #e2e8f0",
  },
  expandedMuted: {
    color: "#64748b",
    fontSize: 12,
  },
  expandedList: {
    display: "grid",
    gap: "12px",
  },
  detailCard: {
    background: "#ffffff",
    border: "1px solid #e2e8f0",
    borderRadius: "8px",
    padding: "15px",
  },
  detailTitle: {
    color: "#172b43",
  },
  detailText: {
    color: "#64748b",
    fontSize: 12,
    marginTop: 5,
  },
  hoursList: {
    display: "grid",
    gap: "7px",
    marginTop: "10px",
  },
  empty: {
    textAlign: "center",
    padding: "55px 20px",
    color: "#8795a5",
    fontSize: 13,
  },
  emptyIcon: {
    fontSize: 32,
    color: "#aab7c5",
    marginBottom: 12,
  },
  error: {
    background: "#fff0f0",
    color: "#b53c3c",
    padding: 13,
    borderRadius: 7,
    marginBottom: 18,
    fontSize: 12,
  },
  success: {
    background: "#e9f7ef",
    color: "#23845d",
    padding: 13,
    borderRadius: 7,
    marginBottom: 18,
    fontSize: 12,
  },
  footerNote: {
    textAlign: "center",
    color: "#9aa6b3",
    fontSize: 10,
    marginTop: 22,
  },
};
