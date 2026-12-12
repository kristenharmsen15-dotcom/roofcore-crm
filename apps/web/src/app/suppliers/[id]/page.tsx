
"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { createClient } from "../../../lib/supabase";
import Sidebar from "../../../components/Sidebar";

type SupplierBranch = {
  id: string;
  branch_name: string;
  branch_number: string | null;
  email: string | null;
  phone: string | null;
  address: Record<string, string> | null;
  is_primary: boolean;
  active: boolean;
};

type SupplierContact = {
  id: string;
  full_name: string;
  job_title: string | null;
  email: string | null;
  phone: string | null;
  mobile: string | null;
  branch_id: string | null;
  is_primary: boolean;
  notes: string | null;
  active: boolean;
};

type Supplier = {
  id: string;
  google_place_id: string | null;
  supplier_number: string;
  name: string;
  supplier_type: string;
  website: string | null;
  email: string | null;
  phone: string | null;
  address: Record<string, string> | null;
  notes: string | null;
  is_preferred: boolean;
  active: boolean;
};

type GoogleDetails = {
  regularOpeningHours?: {
    weekdayDescriptions?: string[];
  };
  currentOpeningHours?: {
    openNow?: boolean;
    weekdayDescriptions?: string[];
  };
};

export default function SupplierProfilePage() {
  const supabase = createClient();
  const params = useParams();
  const supplierId = params.id as string;

  const [supplier, setSupplier] = useState<Supplier | null>(null);
  const [branches, setBranches] = useState<SupplierBranch[]>([]);
  const [contacts, setContacts] = useState<SupplierContact[]>([]);
  const [companyId, setCompanyId] = useState("");

  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const [googleDetails, setGoogleDetails] =
    useState<GoogleDetails | null>(null);
  const [loadingGoogleDetails, setLoadingGoogleDetails] = useState(false);

  const [showBranchForm, setShowBranchForm] = useState(false);
  const [savingBranch, setSavingBranch] = useState(false);

  const [branchForm, setBranchForm] = useState({
    branch_name: "",
    branch_number: "",
    email: "",
    phone: "",
    address_line: "",
    city: "",
    state: "",
    postal_code: "",
    country: "",
    is_primary: false,
  });

  const [showContactForm, setShowContactForm] = useState(false);
  const [savingContact, setSavingContact] = useState(false);

  const [contactForm, setContactForm] = useState({
    full_name: "",
    job_title: "",
    email: "",
    phone: "",
    mobile: "",
    branch_id: "",
    is_primary: false,
    notes: "",
  });

  const [form, setForm] = useState({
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
  });

  async function loadBranches(activeCompanyId: string) {
    const { data, error: branchError } = await supabase
      .from("supplier_branches")
      .select("*")
      .eq("company_id", activeCompanyId)
      .eq("supplier_id", supplierId)
      .order("is_primary", { ascending: false })
      .order("branch_name", { ascending: true });

    if (branchError) {
      setError(branchError.message);
      return;
    }

    setBranches((data ?? []) as SupplierBranch[]);
  }

  async function loadContacts(activeCompanyId: string) {
    const { data, error: contactError } = await supabase
      .from("supplier_contacts")
      .select("*")
      .eq("company_id", activeCompanyId)
      .eq("supplier_id", supplierId)
      .order("is_primary", { ascending: false })
      .order("full_name", { ascending: true });

    if (contactError) {
      setError(contactError.message);
      return;
    }

    setContacts((data ?? []) as SupplierContact[]);
  }

  async function loadGoogleDetails() {
    if (!supplier?.google_place_id) return;

    setLoadingGoogleDetails(true);
    setError("");

    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();

      if (!session) {
        setError("Your session has expired. Please sign in again.");
        return;
      }

      const response = await fetch(
        `/api/suppliers/google-details?id=${encodeURIComponent(supplier.id)}`,
        {
          method: "GET",
          headers: {
            Authorization: `Bearer ${session.access_token}`,
          },
          cache: "no-store",
        }
      );

      const result = await response.json();

      if (!response.ok) {
        throw new Error(
          result.error || "Unable to retrieve supplier opening hours."
        );
      }

      setGoogleDetails(result.google ?? null);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to retrieve supplier opening hours."
      );
    } finally {
      setLoadingGoogleDetails(false);
    }
  }

  useEffect(() => {
    async function initialize() {
      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (!user) {
        window.location.href = "/auth";
        return;
      }

      const { data: memberships, error: membershipError } =
        await supabase
          .from("company_memberships")
          .select("company_id")
          .eq("user_id", user.id)
          .eq("active", true);

      if (membershipError || !memberships?.length) {
        setError(
          membershipError?.message ??
            "No active company membership found."
        );
        setLoading(false);
        return;
      }

      const activeCompanyId = memberships[0].company_id;
      setCompanyId(activeCompanyId);

      const { data, error: supplierError } = await supabase
        .from("suppliers")
        .select("*")
        .eq("id", supplierId)
        .eq("company_id", activeCompanyId)
        .single();

      if (supplierError || !data) {
        setError(supplierError?.message ?? "Supplier not found.");
        setLoading(false);
        return;
      }

      const record = data as Supplier;

      await loadBranches(activeCompanyId);
      await loadContacts(activeCompanyId);

      setSupplier(record);

      setForm({
        name: record.name ?? "",
        supplier_type: record.supplier_type ?? "General",
        website: record.website ?? "",
        email: record.email ?? "",
        phone: record.phone ?? "",
        address_line: record.address?.address_line ?? "",
        city: record.address?.city ?? "",
        state: record.address?.state ?? "",
        postal_code: record.address?.postal_code ?? "",
        country: record.address?.country ?? "",
        notes: record.notes ?? "",
        is_preferred: record.is_preferred,
      });

      setLoading(false);
    }

    void initialize();
  }, [supplierId]);

  async function addBranch(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!companyId || !supplier) return;

    setSavingBranch(true);
    setError("");
    setSuccess("");

    if (branchForm.is_primary) {
      const { error: primaryError } = await supabase
        .from("supplier_branches")
        .update({ is_primary: false })
        .eq("company_id", companyId)
        .eq("supplier_id", supplier.id);

      if (primaryError) {
        setError(primaryError.message);
        setSavingBranch(false);
        return;
      }
    }

    const address = {
      address_line: branchForm.address_line,
      city: branchForm.city,
      state: branchForm.state,
      postal_code: branchForm.postal_code,
      country: branchForm.country,
    };

    const { error: insertError } = await supabase
      .from("supplier_branches")
      .insert({
        company_id: companyId,
        supplier_id: supplier.id,
        branch_name: branchForm.branch_name.trim(),
        branch_number: branchForm.branch_number.trim() || null,
        email: branchForm.email.trim() || null,
        phone: branchForm.phone.trim() || null,
        address,
        is_primary: branchForm.is_primary,
      });

    if (insertError) {
      setError(insertError.message);
      setSavingBranch(false);
      return;
    }

    setBranchForm({
      branch_name: "",
      branch_number: "",
      email: "",
      phone: "",
      address_line: "",
      city: "",
      state: "",
      postal_code: "",
      country: "",
      is_primary: false,
    });

    setShowBranchForm(false);
    setSuccess("Branch added successfully.");

    await loadBranches(companyId);
    setSavingBranch(false);
  }

  async function addContact(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!companyId || !supplier) return;

    setSavingContact(true);
    setError("");
    setSuccess("");

    if (contactForm.is_primary) {
      const { error: primaryError } = await supabase
        .from("supplier_contacts")
        .update({ is_primary: false })
        .eq("company_id", companyId)
        .eq("supplier_id", supplier.id);

      if (primaryError) {
        setError(primaryError.message);
        setSavingContact(false);
        return;
      }
    }

    const { error: insertError } = await supabase
      .from("supplier_contacts")
      .insert({
        company_id: companyId,
        supplier_id: supplier.id,
        branch_id: contactForm.branch_id || null,
        full_name: contactForm.full_name.trim(),
        job_title: contactForm.job_title.trim() || null,
        email: contactForm.email.trim() || null,
        phone: contactForm.phone.trim() || null,
        mobile: contactForm.mobile.trim() || null,
        is_primary: contactForm.is_primary,
        notes: contactForm.notes.trim() || null,
      });

    if (insertError) {
      setError(insertError.message);
      setSavingContact(false);
      return;
    }

    setContactForm({
      full_name: "",
      job_title: "",
      email: "",
      phone: "",
      mobile: "",
      branch_id: "",
      is_primary: false,
      notes: "",
    });

    setShowContactForm(false);
    setSuccess("Supplier contact added successfully.");

    await loadContacts(companyId);
    setSavingContact(false);
  }

  async function saveSupplier(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!companyId || !supplier) return;

    setSaving(true);
    setError("");
    setSuccess("");

    const address = {
      address_line: form.address_line,
      city: form.city,
      state: form.state,
      postal_code: form.postal_code,
      country: form.country,
    };

    const { error: updateError } = await supabase
      .from("suppliers")
      .update({
        name: form.name.trim(),
        supplier_type: form.supplier_type,
        website: form.website.trim() || null,
        email: form.email.trim() || null,
        phone: form.phone.trim() || null,
        address,
        notes: form.notes.trim() || null,
        is_preferred: form.is_preferred,
      })
      .eq("id", supplier.id)
      .eq("company_id", companyId);

    if (updateError) {
      setError(updateError.message);
      setSaving(false);
      return;
    }

    setSupplier({
      ...supplier,
      name: form.name.trim(),
      supplier_type: form.supplier_type,
      website: form.website.trim() || null,
      email: form.email.trim() || null,
      phone: form.phone.trim() || null,
      address,
      notes: form.notes.trim() || null,
      is_preferred: form.is_preferred,
    });

    setEditing(false);
    setSuccess("Supplier information updated successfully.");
    setSaving(false);
  }

  if (loading) {
    return <div style={{ padding: 40 }}>Loading supplier profile...</div>;
  }

  if (!supplier) {
    return (
      <div style={{ padding: 40 }}>
        <p>{error || "Supplier could not be found."}</p>
        <Link href="/suppliers">Back to suppliers</Link>
      </div>
    );
  }

  const address = supplier.address ?? {};

  const weekdayDescriptions =
    googleDetails?.regularOpeningHours?.weekdayDescriptions ??
    googleDetails?.currentOpeningHours?.weekdayDescriptions ??
    [];

  return (
    <div style={styles.app}>
      <Sidebar />

      <main style={styles.main}>
        <Link href="/suppliers" style={styles.backLink}>
          ← Back to supplier directory
        </Link>

        <div style={styles.header}>
          <div>
            <div style={styles.breadcrumb}>
              WORKSPACE / SUPPLIERS / {supplier.supplier_number}
            </div>
            <h1 style={styles.title}>{supplier.name}</h1>
            <p style={styles.subtitle}>
              Supplier account and relationship management
            </p>
          </div>

          <button
            style={styles.primaryButton}
            onClick={() => {
              setEditing(!editing);
              setError("");
              setSuccess("");
            }}
          >
            {editing ? "Cancel editing" : "Edit supplier"}
          </button>
        </div>

        {error && <div style={styles.error}>{error}</div>}
        {success && <div style={styles.success}>{success}</div>}

        <div style={styles.statusRow}>
          <span style={supplier.active ? styles.active : styles.inactive}>
            {supplier.active ? "Active supplier" : "Inactive supplier"}
          </span>

          {supplier.is_preferred && (
            <span style={styles.preferred}>★ Preferred supplier</span>
          )}

          <span style={styles.number}>{supplier.supplier_number}</span>
        </div>

        {editing ? (
          <form onSubmit={saveSupplier} style={styles.card}>
            <h2 style={styles.sectionTitle}>
              Edit supplier information
            </h2>

            <div style={styles.grid}>
              <label style={styles.field}>
                Supplier name *
                <input
                  required
                  value={form.name}
                  onChange={(e) =>
                    setForm({ ...form, name: e.target.value })
                  }
                  style={styles.input}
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
              />
            </label>

            <label style={styles.checkbox}>
              <input
                type="checkbox"
                checked={form.is_preferred}
                onChange={(e) =>
                  setForm({ ...form, is_preferred: e.target.checked })
                }
              />
              Preferred supplier
            </label>

            <button
              type="submit"
              disabled={saving}
              style={styles.primaryButton}
            >
              {saving ? "Saving..." : "Save changes"}
            </button>
          </form>
        ) : (
          <div style={styles.grid}>
            <section style={styles.card}>
              <div style={styles.sectionHeader}>
                <div>
                  <h2 style={styles.sectionTitle}>Supplier branches</h2>
                  <p style={styles.subtitle}>
                    Manage this supplier's locations and branch contacts.
                  </p>
                </div>

                <button
                  type="button"
                  style={styles.primaryButton}
                  onClick={() => setShowBranchForm(!showBranchForm)}
                >
                  {showBranchForm ? "Close form" : "+ Add branch"}
                </button>
              </div>

              {showBranchForm && (
                <form onSubmit={addBranch} style={{ marginTop: 22 }}>
                  <div style={styles.grid}>
                    <label style={styles.field}>
                      Branch name *
                      <input
                        required
                        value={branchForm.branch_name}
                        onChange={(e) =>
                          setBranchForm({
                            ...branchForm,
                            branch_name: e.target.value,
                          })
                        }
                        style={styles.input}
                        placeholder="Example: Amsterdam Branch"
                      />
                    </label>

                    <label style={styles.field}>
                      Branch number
                      <input
                        value={branchForm.branch_number}
                        onChange={(e) =>
                          setBranchForm({
                            ...branchForm,
                            branch_number: e.target.value,
                          })
                        }
                        style={styles.input}
                      />
                    </label>

                    <label style={styles.field}>
                      Email
                      <input
                        type="email"
                        value={branchForm.email}
                        onChange={(e) =>
                          setBranchForm({
                            ...branchForm,
                            email: e.target.value,
                          })
                        }
                        style={styles.input}
                      />
                    </label>

                    <label style={styles.field}>
                      Phone
                      <input
                        value={branchForm.phone}
                        onChange={(e) =>
                          setBranchForm({
                            ...branchForm,
                            phone: e.target.value,
                          })
                        }
                        style={styles.input}
                      />
                    </label>

                    <label style={styles.field}>
                      Street address
                      <input
                        value={branchForm.address_line}
                        onChange={(e) =>
                          setBranchForm({
                            ...branchForm,
                            address_line: e.target.value,
                          })
                        }
                        style={styles.input}
                      />
                    </label>

                    <label style={styles.field}>
                      City
                      <input
                        value={branchForm.city}
                        onChange={(e) =>
                          setBranchForm({
                            ...branchForm,
                            city: e.target.value,
                          })
                        }
                        style={styles.input}
                      />
                    </label>

                    <label style={styles.field}>
                      State / Province
                      <input
                        value={branchForm.state}
                        onChange={(e) =>
                          setBranchForm({
                            ...branchForm,
                            state: e.target.value,
                          })
                        }
                        style={styles.input}
                      />
                    </label>

                    <label style={styles.field}>
                      Postal code
                      <input
                        value={branchForm.postal_code}
                        onChange={(e) =>
                          setBranchForm({
                            ...branchForm,
                            postal_code: e.target.value,
                          })
                        }
                        style={styles.input}
                      />
                    </label>

                    <label style={styles.field}>
                      Country
                      <input
                        value={branchForm.country}
                        onChange={(e) =>
                          setBranchForm({
                            ...branchForm,
                            country: e.target.value,
                          })
                        }
                        style={styles.input}
                      />
                    </label>
                  </div>

                  <label style={styles.checkbox}>
                    <input
                      type="checkbox"
                      checked={branchForm.is_primary}
                      onChange={(e) =>
                        setBranchForm({
                          ...branchForm,
                          is_primary: e.target.checked,
                        })
                      }
                    />
                    Set as primary branch
                  </label>

                  <button
                    type="submit"
                    disabled={savingBranch}
                    style={styles.primaryButton}
                  >
                    {savingBranch ? "Saving..." : "Save branch"}
                  </button>
                </form>
              )}

              <div style={{ marginTop: 20 }}>
                {branches.length === 0 ? (
                  <p style={styles.note}>
                    No branches have been added yet.
                  </p>
                ) : (
                  branches.map((branch) => (
                    <div key={branch.id} style={styles.record}>
                      <div style={styles.recordHeader}>
                        <strong>{branch.branch_name}</strong>
                        {branch.is_primary && (
                          <span style={styles.preferred}>
                            Primary branch
                          </span>
                        )}
                      </div>

                      <p style={styles.note}>
                        {branch.branch_number || "No branch number"}
                        {" · "}
                        {branch.active ? "Active" : "Inactive"}
                      </p>

                      <p style={styles.note}>
                        {branch.email || "No email"} ·{" "}
                        {branch.phone || "No phone"}
                      </p>

                      <p style={styles.note}>
                        {[
                          branch.address?.address_line,
                          branch.address?.city,
                          branch.address?.state,
                          branch.address?.postal_code,
                          branch.address?.country,
                        ]
                          .filter(Boolean)
                          .join(", ") || "No address added"}
                      </p>
                    </div>
                  ))
                )}
              </div>
            </section>

            <section style={styles.card}>
              <h2 style={styles.sectionTitle}>Supplier information</h2>
              <Info label="Supplier name" value={supplier.name} />
              <Info label="Supplier number" value={supplier.supplier_number} />
              <Info label="Supplier type" value={supplier.supplier_type} />
              <Info label="Website" value={supplier.website} />
            </section>

            <section style={styles.card}>
              <h2 style={styles.sectionTitle}>Contact information</h2>
              <Info label="Email" value={supplier.email} />
              <Info label="Phone" value={supplier.phone} />
              <Info label="Street address" value={address.address_line} />
              <Info label="City" value={address.city} />
              <Info label="State / Province" value={address.state} />
              <Info label="Postal code" value={address.postal_code} />
              <Info label="Country" value={address.country} />
            </section>

            <section style={styles.card}>
              <div style={styles.sectionHeader}>
                <div>
                  <h2 style={styles.sectionTitle}>Opening hours</h2>
                  <p style={styles.subtitle}>
                    Live operating hours retrieved from Google.
                  </p>
                </div>

                {supplier.google_place_id && (
                  <button
                    type="button"
                    style={styles.primaryButton}
                    onClick={loadGoogleDetails}
                    disabled={loadingGoogleDetails}
                  >
                    {loadingGoogleDetails
                      ? "Loading hours..."
                      : googleDetails
                        ? "Refresh hours"
                        : "Load opening hours"}
                  </button>
                )}
              </div>

              {!supplier.google_place_id ? (
                <p style={styles.note}>
                  This supplier is not linked to a Google Business listing.
                </p>
              ) : loadingGoogleDetails && !googleDetails ? (
                <p style={styles.note}>Loading opening hours...</p>
              ) : googleDetails ? (
                <>
                  <div style={{ marginBottom: 20 }}>
                    {googleDetails.currentOpeningHours?.openNow === true ? (
                      <span style={styles.openStatus}>
                        Currently Open
                      </span>
                    ) : googleDetails.currentOpeningHours?.openNow === false ? (
                      <span style={styles.closedStatus}>
                        Currently Closed
                      </span>
                    ) : (
                      <span style={styles.unknownStatus}>
                        Current status unavailable
                      </span>
                    )}
                  </div>

                  <h3 style={styles.hoursHeading}>Weekly schedule</h3>

                  {weekdayDescriptions.length > 0 ? (
                    weekdayDescriptions.map((day, index) => (
                      <div key={index} style={styles.hoursRow}>
                        {day}
                      </div>
                    ))
                  ) : (
                    <p style={styles.note}>
                      Google has not provided weekly opening hours for this supplier.
                    </p>
                  )}
                </>
              ) : (
                <p style={styles.note}>
                  Select Load opening hours to retrieve the latest information.
                </p>
              )}
            </section>

            <section style={{ ...styles.card, gridColumn: "1 / -1" }}>
              <h2 style={styles.sectionTitle}>Account notes</h2>
              <p style={styles.note}>
                {supplier.notes || "No account notes have been added."}
              </p>
            </section>
          </div>
        )}

        <section style={styles.card}>
          <div style={styles.sectionHeader}>
            <div>
              <h2 style={styles.sectionTitle}>Supplier contacts</h2>
              <p style={styles.subtitle}>
                Manage representatives and their branch assignments.
              </p>
            </div>

            <button
              type="button"
              style={styles.primaryButton}
              onClick={() => setShowContactForm(!showContactForm)}
            >
              {showContactForm ? "Close form" : "+ Add contact"}
            </button>
          </div>

          {showContactForm && (
            <form onSubmit={addContact} style={{ marginTop: 22 }}>
              <div style={styles.grid}>
                <label style={styles.field}>
                  Full name *
                  <input
                    required
                    value={contactForm.full_name}
                    onChange={(e) =>
                      setContactForm({
                        ...contactForm,
                        full_name: e.target.value,
                      })
                    }
                    style={styles.input}
                    placeholder="Contact name"
                  />
                </label>

                <label style={styles.field}>
                  Job title
                  <input
                    value={contactForm.job_title}
                    onChange={(e) =>
                      setContactForm({
                        ...contactForm,
                        job_title: e.target.value,
                      })
                    }
                    style={styles.input}
                    placeholder="Sales Representative"
                  />
                </label>

                <label style={styles.field}>
                  Email
                  <input
                    type="email"
                    value={contactForm.email}
                    onChange={(e) =>
                      setContactForm({
                        ...contactForm,
                        email: e.target.value,
                      })
                    }
                    style={styles.input}
                  />
                </label>

                <label style={styles.field}>
                  Phone
                  <input
                    value={contactForm.phone}
                    onChange={(e) =>
                      setContactForm({
                        ...contactForm,
                        phone: e.target.value,
                      })
                    }
                    style={styles.input}
                  />
                </label>

                <label style={styles.field}>
                  Mobile
                  <input
                    value={contactForm.mobile}
                    onChange={(e) =>
                      setContactForm({
                        ...contactForm,
                        mobile: e.target.value,
                      })
                    }
                    style={styles.input}
                  />
                </label>

                <label style={styles.field}>
                  Assigned branch
                  <select
                    value={contactForm.branch_id}
                    onChange={(e) =>
                      setContactForm({
                        ...contactForm,
                        branch_id: e.target.value,
                      })
                    }
                    style={styles.input}
                  >
                    <option value="">No branch assigned</option>
                    {branches.map((branch) => (
                      <option key={branch.id} value={branch.id}>
                        {branch.branch_name}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <label style={styles.field}>
                Notes
                <textarea
                  value={contactForm.notes}
                  onChange={(e) =>
                    setContactForm({
                      ...contactForm,
                      notes: e.target.value,
                    })
                  }
                  style={styles.textarea}
                  placeholder="Contact preferences or other useful information..."
                />
              </label>

              <label style={styles.checkbox}>
                <input
                  type="checkbox"
                  checked={contactForm.is_primary}
                  onChange={(e) =>
                    setContactForm({
                      ...contactForm,
                      is_primary: e.target.checked,
                    })
                  }
                />
                Set as primary contact
              </label>

              <button
                type="submit"
                disabled={savingContact}
                style={styles.primaryButton}
              >
                {savingContact ? "Saving..." : "Save contact"}
              </button>
            </form>
          )}

          <div style={{ marginTop: 20 }}>
            {contacts.length === 0 ? (
              <p style={styles.note}>
                No contacts have been added yet.
              </p>
            ) : (
              contacts.map((contact) => {
                const assignedBranch = branches.find(
                  (branch) => branch.id === contact.branch_id
                );

                return (
                  <div key={contact.id} style={styles.record}>
                    <div style={styles.recordHeader}>
                      <div>
                        <strong>{contact.full_name}</strong>
                        {contact.job_title && (
                          <p style={styles.note}>{contact.job_title}</p>
                        )}
                      </div>

                      {contact.is_primary && (
                        <span style={styles.preferred}>
                          Primary contact
                        </span>
                      )}
                    </div>

                    <p style={styles.note}>
                      {contact.email || "No email"} ·{" "}
                      {contact.phone || "No phone"}
                    </p>

                    <p style={styles.note}>
                      Mobile: {contact.mobile || "—"}
                    </p>

                    <p style={styles.note}>
                      Branch: {assignedBranch?.branch_name || "Not assigned"}
                    </p>

                    {contact.notes && (
                      <p style={styles.note}>{contact.notes}</p>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </section>

        <section style={styles.card}>
          <h2 style={styles.sectionTitle}>Supplier management</h2>
          <p style={styles.subtitle}>
            The following sections will be managed from this supplier profile.
          </p>

          <div style={styles.featureGrid}>
            <Feature
              title="Branches"
              description="Manage supplier locations."
            />
            <Feature
              title="Contacts"
              description="Store supplier representatives."
            />
            <Feature
              title="Product catalogue"
              description="Manage available materials and products."
            />
            <Feature
              title="Pricing"
              description="Track supplier prices and currencies."
            />
            <Feature
              title="Purchase orders"
              description="Create and track supplier orders."
            />
          </div>
        </section>
      </main>
    </div>
  );
}

function Info({
  label,
  value,
}: {
  label: string;
  value: string | null | undefined;
}) {
  return (
    <div style={styles.info}>
      <div style={styles.infoLabel}>{label}</div>
      <div style={styles.infoValue}>{value || "—"}</div>
    </div>
  );
}

function Feature({
  title,
  description,
}: {
  title: string;
  description: string;
}) {
  return (
    <div style={styles.feature}>
      <strong>{title}</strong>
      <p>{description}</p>
      <span>Coming next</span>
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
  backLink: {
    color: "#23845d",
    fontSize: 12,
    textDecoration: "none",
    fontWeight: 700,
  },
  header: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    gap: 20,
    margin: "25px 0",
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
  statusRow: {
    display: "flex",
    alignItems: "center",
    gap: 10,
    flexWrap: "wrap",
    marginBottom: 22,
  },
  active: {
    background: "#e5f5ed",
    color: "#23845d",
    padding: "7px 11px",
    borderRadius: 20,
    fontSize: 11,
    fontWeight: 700,
  },
  inactive: {
    background: "#f0f1f3",
    color: "#758292",
    padding: "7px 11px",
    borderRadius: 20,
    fontSize: 11,
    fontWeight: 700,
  },
  preferred: {
    background: "#fff5dc",
    color: "#9b741b",
    padding: "7px 11px",
    borderRadius: 20,
    fontSize: 11,
    fontWeight: 700,
  },
  number: {
    color: "#8795a5",
    fontSize: 11,
  },
  grid: {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))",
    gap: 18,
    marginBottom: 20,
  },
  card: {
    background: "#fff",
    border: "1px solid #e6ecf2",
    borderRadius: 10,
    padding: 24,
    marginBottom: 20,
    minWidth: 0,
  },
  sectionTitle: {
    margin: "0 0 20px",
    color: "#172b43",
    fontSize: 17,
  },
  sectionHeader: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    gap: 12,
    flexWrap: "wrap",
  },
  info: {
    padding: "11px 0",
    borderBottom: "1px solid #edf1f5",
  },
  infoLabel: {
    color: "#8795a5",
    fontSize: 10,
    marginBottom: 5,
    textTransform: "uppercase",
    letterSpacing: 0.6,
  },
  infoValue: {
    color: "#34475d",
    fontSize: 13,
    overflowWrap: "anywhere",
  },
  note: {
    color: "#52647a",
    fontSize: 13,
    whiteSpace: "pre-wrap",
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
    minHeight: 90,
    boxSizing: "border-box",
    padding: 12,
    border: "1px solid #dce4ec",
    borderRadius: 6,
    fontSize: 13,
  },
  checkbox: {
    display: "flex",
    gap: 9,
    alignItems: "center",
    color: "#52647a",
    fontSize: 12,
    marginBottom: 20,
  },
  featureGrid: {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))",
    gap: 12,
  },
  feature: {
    border: "1px solid #e6ecf2",
    borderRadius: 8,
    padding: 16,
  },
  record: {
    padding: 16,
    border: "1px solid #e6ecf2",
    borderRadius: 8,
    marginBottom: 12,
  },
  recordHeader: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    gap: 12,
    flexWrap: "wrap",
  },
  hoursHeading: {
    fontSize: 13,
    color: "#34475d",
    marginBottom: 12,
  },
  hoursRow: {
    padding: "11px 0",
    borderBottom: "1px solid #edf1f5",
    color: "#34475d",
    fontSize: 13,
  },
  openStatus: {
    display: "inline-block",
    background: "#e5f5ed",
    color: "#23845d",
    padding: "8px 13px",
    borderRadius: 20,
    fontSize: 12,
    fontWeight: 700,
  },
  closedStatus: {
    display: "inline-block",
    background: "#fff0f0",
    color: "#b53c3c",
    padding: "8px 13px",
    borderRadius: 20,
    fontSize: 12,
    fontWeight: 700,
  },
  unknownStatus: {
    display: "inline-block",
    background: "#f0f1f3",
    color: "#758292",
    padding: "8px 13px",
    borderRadius: 20,
    fontSize: 12,
    fontWeight: 700,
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
};
