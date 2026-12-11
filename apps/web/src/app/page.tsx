const modules = [
  ["Buildings", "Permanent property records and roof history"],
  ["Jobs", "Projects, assignments, status and scheduling"],
  ["Customers", "Owners, contacts and billing details"],
  ["Documents", "Plans, drawings, RAMS and site photographs"],
  ["Workforce", "Employee accounts, crews and permissions"],
  ["Time & attendance", "Job-linked timesheets and approvals"],
];

export default function Home() {
  return (
    <main style={{ maxWidth: 1120, margin: "0 auto", padding: 32 }}>
      <header style={{ background: "#172d40", color: "white", padding: 28, borderRadius: 16 }}>
        <div style={{ fontSize: 13, opacity: .8, letterSpacing: 2 }}>ROOFING OPERATIONS PLATFORM</div>
        <h1 style={{ margin: "10px 0 4px" }}>RoofCore CRM</h1>
        <p style={{ margin: 0, opacity: .85 }}>Your roofing business, connected.</p>
      </header>
      <p style={{ marginTop: 18 }}><a href="/auth" style={{ display: "inline-block", background: "#172d40", color: "white", padding: "12px 16px", borderRadius: 8, textDecoration: "none" }}>Sign in / Register</a></p>
      <section style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(230px,1fr))", gap: 16, marginTop: 24 }}>
        {modules.map(([name, description]) => (
          <article key={name} style={{ background: "white", padding: 22, borderRadius: 12, border: "1px solid #e1e6eb" }}>
            <h2 style={{ fontSize: 18, margin: "0 0 8px" }}>{name}</h2>
            <p style={{ color: "#617080", lineHeight: 1.5, margin: 0 }}>{description}</p>
          </article>
        ))}
      </section>
      <p style={{ color: "#697887", fontSize: 13, marginTop: 24 }}>
        Development scaffold · Authentication and tenant onboarding are the next implementation milestone.
      </p>
    </main>
  );
}
