const documents = [
  {
    number: "01",
    category: "Foundation",
    title: "Enterprise Constitution",
    description: "The foundational principles and highest level of authority in the LUXIONEX governance model.",
    href: "https://github.com/Ramyromel/luxionex/blob/main/docs/source/constitution/Enterprise-Constitution.md",
  },
  {
    number: "02",
    category: "Framework",
    title: "Governance Framework",
    description: "How principles become a coherent system of standards, policies, controls, and verification.",
    href: "https://github.com/Ramyromel/luxionex/blob/main/docs/source/framework/Governance-Framework.md",
  },
  {
    number: "03",
    category: "Security",
    title: "Security Policy",
    description: "Security requirements and governance expectations for the LUXIONEX documentation framework.",
    href: "https://github.com/Ramyromel/luxionex/blob/main/docs/source/policies/core/Security-Policy.md",
  },
  {
    number: "04",
    category: "Evidence",
    title: "Evidence Governance Standard",
    description: "Guidance for collecting, classifying, retaining, and tracing governance evidence.",
    href: "https://github.com/Ramyromel/luxionex/blob/main/docs/source/standards/core/Evidence-Governance-Standard.md",
  },
  {
    number: "05",
    category: "Verification",
    title: "Verification Procedure",
    description: "A repeatable process for checking governance requirements and recording outcomes.",
    href: "https://github.com/Ramyromel/luxionex/blob/main/docs/source/procedures/core/Verification-Procedure.md",
  },
];

const layers = [
  ["01", "Constitution", "Authority"],
  ["02", "Framework", "Architecture"],
  ["03", "Standards", "Requirements"],
  ["04", "Policies", "Direction"],
  ["05", "Controls", "Safeguards"],
  ["06", "Procedures", "Execution"],
  ["07", "Specifications", "Precision"],
  ["08", "Templates", "Resources"],
];

export default function Home() {
  return (
    <main className="cosmos-shell">
      <div className="ambient ambient-one" aria-hidden="true" />
      <div className="ambient ambient-two" aria-hidden="true" />
      <header className="site-header">
        <a aria-label="LUXIONEX home" className="brand" href="#">
          <span className="brand-symbol" aria-hidden="true"><span>L</span></span>
          <span className="brand-name">LUXIONEX<small>GOVERNANCE SYSTEMS</small></span>
        </a>
        <nav aria-label="Main navigation" className="main-nav">
          <a href="#architecture">Architecture</a>
          <a href="#library">Knowledge core</a>
          <a className="nav-github" href="https://github.com/Ramyromel/luxionex" rel="noreferrer" target="_blank">
            Repository <span aria-hidden="true">↗</span>
          </a>
        </nav>
      </header>

      <section aria-labelledby="hero-title" className="hero">
        <div className="hero-copy">
          <p className="eyebrow"><span className="signal" aria-hidden="true" /> AN EVIDENCE-FIRST GOVERNANCE ARCHITECTURE <span className="eyebrow-index">/ 001</span></p>
          <h1 id="hero-title">Beyond the<br />known<span className="title-stop">.</span><br /><em>Into the ordered.</em></h1>
          <p className="hero-description">
            The universe is complex. Systems should not be. LUXIONEX is designed to connect
            architecture, policy, security, and evidence through one coherent
            governance model.
          </p>
          <div className="hero-actions">
            <a className="button button-primary" href="#library">Enter the knowledge core <span aria-hidden="true">↗</span></a>
            <a className="button button-quiet" href="#architecture">Explore the architecture <span aria-hidden="true">↓</span></a>
          </div>
          <div className="hero-footnote"><span className="footnote-line" /> FOUNDATIONAL RELEASE <span className="footnote-separator">·</span> VERSION 0.1 <span className="footnote-separator">·</span> DOCUMENTS EVOLVING</div>
        </div>

        <div className="cosmic-stage" aria-label="Abstract orbital visualization of the LUXIONEX governance core">
          <div className="stage-coordinate coordinate-top">LX / CORE-01 <span>SECTOR 08</span></div>
          <div className="star-field star-field-back" aria-hidden="true" />
          <div className="orbit orbit-wide" aria-hidden="true" />
          <div className="orbit orbit-mid" aria-hidden="true" />
          <div className="orbit orbit-tilt" aria-hidden="true" />
          <div className="planet-halo" aria-hidden="true" />
          <div className="core-sphere" aria-hidden="true"><span className="core-glint" /></div>
          <div className="core-crosshair" aria-hidden="true" />
          <div className="orbit-node node-one" aria-hidden="true" />
          <div className="orbit-node node-two" aria-hidden="true" />
          <div className="orbit-node node-three" aria-hidden="true" />
          <div className="stage-label label-left"><span>01</span> PRINCIPLE</div>
          <div className="stage-label label-right"><span>08</span> STRUCTURE</div>
          <div className="stage-coordinate coordinate-bottom">EVIDENCE → DECISION → VERIFICATION</div>
        </div>
      </section>

      <section aria-label="LUXIONEX framework overview" className="signal-strip">
        <div><span className="strip-number">08</span><span className="strip-label">Governance layers</span></div>
        <div><span className="strip-number">05</span><span className="strip-label">Foundational documents</span></div>
        <div><span className="strip-number">01</span><span className="strip-label">Evidence-first model</span></div>
        <p><span className="signal signal-small" /> BUILT AROUND EVIDENCE</p>
      </section>

      <section aria-labelledby="architecture-title" className="architecture section-wrap" id="architecture">
        <div className="section-kicker"><span>01</span> SYSTEM ARCHITECTURE</div>
        <div className="section-heading">
          <h2 id="architecture-title">Complexity, <em>made coherent.</em></h2>
          <p>A defined path from authority to action. Each layer has a distinct role, with implementation and verification maturity disclosed separately.</p>
        </div>
        <div className="architecture-grid">
          <article className="architecture-card">
            <div className="architecture-card-top"><span>PHASE / 01</span><span className="card-orb orb-violet" /></div>
            <p className="card-index">01 — 02</p>
            <h3>Establish<br />authority.</h3>
            <p>Constitution and framework define the principles, boundaries, and structure that guide the system.</p>
            <span className="card-bottom">DIRECTION <span>↗</span></span>
          </article>
          <article className="architecture-card">
            <div className="architecture-card-top"><span>PHASE / 02</span><span className="card-orb orb-cyan" /></div>
            <p className="card-index">03 — 05</p>
            <h3>Translate into<br />controls.</h3>
            <p>Standards, policies, and controls turn governance intent into explicit, reviewable expectations.</p>
            <span className="card-bottom">STRUCTURE <span>↗</span></span>
          </article>
          <article className="architecture-card">
            <div className="architecture-card-top"><span>PHASE / 03</span><span className="card-orb orb-blue" /></div>
            <p className="card-index">06 — 08</p>
            <h3>Verify<br />and evolve.</h3>
            <p>Procedures, specifications, and templates support repeatable execution and continuous improvement.</p>
            <span className="card-bottom">ASSURANCE <span>↗</span></span>
          </article>
        </div>
      </section>

      <section aria-labelledby="layers-title" className="layers-section section-wrap">
        <div className="layers-intro">
          <div className="section-kicker"><span>02</span> THE GOVERNANCE MODEL</div>
          <h2 id="layers-title">Eight layers.<br /><em>One coherent system.</em></h2>
          <p>A structured model that connects high-level authority to practical resources without blurring their responsibilities.</p>
        </div>
        <div className="layers-panel">
          <div className="layers-panel-head"><span>GOVERNANCE STACK</span><span>01 / 08 — 08 / 08</span></div>
          <div className="layers-list">
            {layers.map(([number, name, role]) => (
              <div className="layer-row" key={number}>
                <span className="layer-number">{number}</span>
                <span className="layer-name">{name}</span>
                <span className="layer-role">{role}</span>
                <span className="layer-mark" aria-hidden="true">↗</span>
              </div>
            ))}
          </div>
          <div className="layers-panel-foot"><span>AUTHORITY</span><span className="layer-continuum" /><span>IMPLEMENTATION</span></div>
        </div>
      </section>

      <section aria-labelledby="library-title" className="library-section section-wrap" id="library">
        <div className="section-kicker"><span>03</span> KNOWLEDGE CORE</div>
        <div className="section-heading library-heading">
          <h2 id="library-title">Explore the <em>source.</em></h2>
          <a className="all-documents" href="https://github.com/Ramyromel/luxionex/tree/main/docs/source" rel="noreferrer" target="_blank">OPEN DOCUMENT INDEX <span>↗</span></a>
        </div>
        <div className="document-grid">
          {documents.map((document) => (
            <a className="document-card" href={document.href} key={document.number} rel="noreferrer" target="_blank">
              <div className="document-meta"><span>{document.category}</span><span>DOC / {document.number}</span></div>
              <h3>{document.title}</h3>
              <p>{document.description}</p>
              <span className="document-arrow" aria-hidden="true">↗</span>
            </a>
          ))}
        </div>
        <p className="library-note"><span className="signal signal-small" /> DOCUMENTATION IS EVOLVING — OPEN THE SOURCE TO REVIEW THE CURRENT MATERIAL.</p>
      </section>

      <footer className="site-footer">
        <a aria-label="LUXIONEX home" className="brand" href="#">
          <span className="brand-symbol" aria-hidden="true"><span>L</span></span>
          <span className="brand-name">LUXIONEX<small>GOVERNANCE SYSTEMS</small></span>
        </a>
        <p>Governance for systems that earn trust.</p>
        <a href="https://github.com/Ramyromel/luxionex" rel="noreferrer" target="_blank">EXPLORE REPOSITORY <span>↗</span></a>
      </footer>
    </main>
  );
}
