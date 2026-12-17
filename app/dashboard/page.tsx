type ModuleStatus = "prototype" | "planned" | "stub" | "not-connected";

type ModuleCard = {
  id: string;
  name: string;
  status: ModuleStatus;
  capabilities: string[];
};

const MODULES: ModuleCard[] = [
  {
    id: "executive",
    name: "Executive Agent",
    status: "prototype",
    capabilities: ["orchestration", "routing", "decision"],
  },
  {
    id: "development",
    name: "Development Agent",
    status: "planned",
    capabilities: ["code-review", "github", "ci/cd"],
  },
  {
    id: "commerce",
    name: "Commerce Agent",
    status: "stub",
    capabilities: ["market-data", "orders"],
  },
  {
    id: "marketing",
    name: "Marketing Agent",
    status: "planned",
    capabilities: ["content", "analytics"],
  },
  {
    id: "operations",
    name: "Operations Agent",
    status: "not-connected",
    capabilities: ["monitoring", "alerts", "logs"],
  },
];

const STATUS_LABEL: Record<ModuleStatus, string> = {
  prototype: "Prototype",
  planned: "Planned",
  stub: "Stub",
  "not-connected": "Not connected",
};

const STATUS_COLOR: Record<ModuleStatus, string> = {
  prototype: "#a78bfa",
  planned: "#eab308",
  stub: "#f97316",
  "not-connected": "#64748b",
};

const CONNECTORS = [
  { name: "GitHub", state: "Implemented adapter", detail: "Read-only repository access" },
  { name: "OpenAI", state: "Implemented adapter", detail: "Optional server-side connector" },
  { name: "Binance", state: "Stub", detail: "No market-data or trading execution" },
];

export default function Dashboard() {
  const prototypeCount = MODULES.filter((module) => module.status === "prototype").length;
  const plannedCount = MODULES.filter((module) => module.status === "planned").length;
  const unavailableCount = MODULES.filter((module) =>
    module.status === "stub" || module.status === "not-connected"
  ).length;

  return (
    <main
      style={{
        minHeight: "100vh",
        background: "#080b17",
        color: "#f1f5ff",
        fontFamily: "system-ui, -apple-system, sans-serif",
        padding: "clamp(1rem, 4vw, 2.5rem)",
      }}
    >
      <div style={{ maxWidth: 1120, margin: "0 auto" }}>
        <header style={{ marginBottom: "2rem" }}>
          <p style={{ color: "#a78bfa", fontSize: 11, letterSpacing: ".18em", fontWeight: 700 }}>
            LUXIONEX / SYSTEM MAP
          </p>
          <h1 style={{ margin: "0.5rem 0", fontSize: "clamp(1.8rem, 5vw, 2.6rem)" }}>
            Architecture overview
          </h1>
          <p style={{ maxWidth: 680, color: "#a0abc4", lineHeight: 1.7, margin: 0 }}>
            An implementation-status view of the modules currently represented in the repository.
            This page is a static architecture map, not a live telemetry dashboard. No real-time
            agent health or connector availability is being reported here.
          </p>
        </header>

        <section aria-label="Implementation summary" style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(145px, 1fr))",
          gap: 12,
          marginBottom: "2rem",
        }}>
          {[
            { label: "Prototype modules", value: prototypeCount, color: "#a78bfa" },
            { label: "Planned modules", value: plannedCount, color: "#eab308" },
            { label: "Stub / disconnected", value: unavailableCount, color: "#94a3b8" },
          ].map((item) => (
            <div key={item.label} style={{
              background: "#11182a",
              border: "1px solid #26324b",
              borderRadius: 10,
              padding: "1rem",
            }}>
              <div style={{ fontSize: "1.8rem", fontWeight: 800, color: item.color }}>{item.value}</div>
              <div style={{ color: "#9aa7c2", fontSize: 12 }}>{item.label}</div>
            </div>
          ))}
        </section>

        <section aria-labelledby="modules-heading">
          <h2 id="modules-heading" style={{ fontSize: 17, marginBottom: 12 }}>Agent modules</h2>
          <div style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 260px), 1fr))",
            gap: 12,
          }}>
            {MODULES.map((module) => (
              <article key={module.id} style={{
                background: "#11182a",
                border: "1px solid #26324b",
                borderRadius: 10,
                padding: "1.1rem",
              }}>
                <div style={{ display: "flex", alignItems: "center", gap: 9, marginBottom: 14 }}>
                  <span aria-hidden="true" style={{
                    width: 8,
                    height: 8,
                    borderRadius: "50%",
                    background: STATUS_COLOR[module.status],
                    boxShadow: module.status === "prototype" ? "0 0 10px #a78bfa" : "none",
                  }} />
                  <strong>{module.name}</strong>
                  <span style={{
                    marginLeft: "auto",
                    color: STATUS_COLOR[module.status],
                    fontSize: 10,
                    fontWeight: 700,
                  }}>{STATUS_LABEL[module.status]}</span>
                </div>
                <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                  {module.capabilities.map((capability) => (
                    <span key={capability} style={{
                      background: "#202b42",
                      color: "#aab6cf",
                      borderRadius: 5,
                      padding: "4px 7px",
                      fontSize: 10,
                    }}>{capability}</span>
                  ))}
                </div>
              </article>
            ))}
          </div>
        </section>

        <section aria-labelledby="connectors-heading" style={{ marginTop: "2.5rem" }}>
          <h2 id="connectors-heading" style={{ fontSize: 17, marginBottom: 12 }}>Connector implementation</h2>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 240px), 1fr))", gap: 12 }}>
            {CONNECTORS.map((connector) => (
              <article key={connector.name} style={{
                background: "#11182a",
                border: "1px solid #26324b",
                borderRadius: 10,
                padding: "1rem",
              }}>
                <strong>{connector.name}</strong>
                <p style={{ color: "#a78bfa", fontSize: 11, margin: "8px 0 4px" }}>{connector.state}</p>
                <p style={{ color: "#8794af", fontSize: 12, margin: 0 }}>{connector.detail}</p>
              </article>
            ))}
          </div>
        </section>

        <footer style={{ marginTop: "3rem", paddingTop: "1rem", borderTop: "1px solid #26324b", color: "#64748b", fontSize: 11 }}>
          LUXIONEX · Implementation disclosure · Not a production health monitor
        </footer>
      </div>
    </main>
  );
}
