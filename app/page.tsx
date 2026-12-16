const documents = [
  {
    number: "01",
    category: "Foundation",
    title: "Enterprise Constitution",
    description:
      "The foundational principles and highest level of authority in the LUXIONEX governance model.",
    href: "https://github.com/Ramyromel/luxionex/blob/main/docs/source/constitution/Enterprise-Constitution.md",
  },
  {
    number: "02",
    category: "Framework",
    title: "Governance Framework",
    description:
      "How principles become a coherent system of standards, policies, controls, and verification.",
    href: "https://github.com/Ramyromel/luxionex/blob/main/docs/source/framework/Governance-Framework.md",
  },
  {
    number: "03",
    category: "Security",
    title: "Security Policy",
    description:
      "Security requirements and governance expectations for the LUXIONEX documentation framework.",
    href: "https://github.com/Ramyromel/luxionex/blob/main/docs/source/policies/core/Security-Policy.md",
  },
  {
    number: "04",
    category: "Evidence",
    title: "Evidence Governance Standard",
    description:
      "Guidance for collecting, classifying, retaining, and tracing governance evidence.",
    href: "https://github.com/Ramyromel/luxionex/blob/main/docs/source/standards/core/Evidence-Governance-Standard.md",
  },
  {
    number: "05",
    category: "Verification",
    title: "Verification Procedure",
    description:
      "A repeatable process for checking governance requirements and recording outcomes.",
    href: "https://github.com/Ramyromel/luxionex/blob/main/docs/source/procedures/core/Verification-Procedure.md",
  },
];

const layers = [
  "Constitution",
  "Framework",
  "Standards",
  "Policies",
  "Controls",
  "Procedures",
  "Specifications",
  "Templates",
];

export default function Home() {
  return (
    <main>
      <header className="site-header">
        <a aria-label="LUXIONEX home" className="wordmark" href="#">
          <span className="wordmark-mark" aria-hidden="true">
            L
  ...[truncated]