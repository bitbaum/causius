import { SETTLEMENT_EVAL_CASES } from "../eval/settlement";
import { locales } from "../i18n/routing";
import { JURISDICTION_PRESETS } from "./clause";
import { COUNTRIES, MARKETS } from "./jurisdictions";
import { TRANSLATION_LANGUAGES } from "./languages";
import { ROUTES } from "./routes";
import { WORKFLOWS } from "./workflows";

/**
 * Causius investor data room, as data.
 *
 * Every figure here is either computed directly from the codebase or dated and
 * checkable by the reader. No invented TAM estimates, no made-up projections,
 * no inflated traction numbers. Written once in English (the chrome around it
 * stays localised across EN / DE / FR / IT).
 */

export const METRICS_READ_ON = "9 December 2026";

export interface InvestorMetric {
  label: string;
  value: string;
  verify: string;
}

export interface InvestorSection {
  id: string;
  title: string;
  body: readonly string[];
  links?: readonly { label: string; href: string }[];
}

export const INVESTOR_METRICS: readonly InvestorMetric[] = [
  {
    label: "Live at",
    value: "causius.orangecat.ch",
    verify: "Open /en/settlement and /en/clause",
  },
  {
    label: "Built since",
    value: "10 September 2026",
    verify: "git log",
  },
  {
    label: "Flagship settlement wedge",
    value: "Symmetric Offense + Defense -> Fair Settlement + drop-in contract clause",
    verify: "/en/settlement and /en/clause",
  },
  {
    label: "Confidentiality architecture",
    value: "Per-room & per-matter AES-256-GCM vault isolation, #token= fragment links, PII redaction before AI",
    verify: "lib/settlement-rooms.ts, lib/redact.ts and lib/crypto.ts",
  },
  {
    label: "Global commercial hub presets",
    value: `${JURISDICTION_PRESETS.length} global hubs (CISG/UNCITRAL, CH, UK, SG, US, HK, UAE DIFC, EU, LatAm, IN) + custom`,
    verify: "/en/clause",
  },
  {
    label: "Official statute backbone",
    value: "Live Solon API integration (75,110 acts across 92 authorities incl. CH, LI, UK, EU, DE, AT, EE, LUX)",
    verify: "https://solon.orangecat.ch/api/v1/law/coverage",
  },
  {
    label: "Jurisdiction coverage",
    value: `${MARKETS.length} live official-statute markets (CH 26 cantons, LI) + ${COUNTRIES.length} pickable global countries`,
    verify: "lib/jurisdictions.ts",
  },
  {
    label: "Structured legal workflows",
    value: String(WORKFLOWS.length),
    verify: "lib/workflows.ts",
  },
  {
    label: "Evaluations in repo",
    value: `${SETTLEMENT_EVAL_CASES.length} multi-market settlement cases + 21 deadline-extraction letters`,
    verify: "eval/settlement.ts and eval/letters/",
  },
  {
    label: "Languages",
    value: `${locales.length} interface (${locales.join(", ")}) · ${TRANSLATION_LANGUAGES.length} translation targets`,
    verify: "i18n/routing.ts and lib/languages.ts",
  },
  {
    label: "Model spend today",
    value: "CHF 0 on shared free chain (plus bring-your-own-key)",
    verify: "/en/settings",
  },
  {
    label: "Commercial stage",
    value: "Pre-revenue: settlement workbench, sealed two-party rooms, clause builder, profile hub, and matter engine live",
    verify: "/en/roadmap",
  },
];

export const INVESTOR_SECTIONS: readonly InvestorSection[] = [
  {
    id: "wedge",
    title: "The viral distribution wedge: embed AI settlement inside contracts",
    body: [
      "Most legal-tech products try to sell seats to law firms whose revenue model depends on billable hours. Causius flips the distribution channel: a one-paragraph first-line settlement clause copied directly into VC term sheets, founder agreements, SAFEs, and B2B contracts.",
      "Every contract carrying the Causius Clause turns both counterparties into Causius users automatically the moment a disagreement occurs — before anyone retains litigators or pays arbitration filing fees.",
    ],
    links: [
      { label: "Open the clause builder", href: ROUTES.clause },
      { label: "Try the settlement workbench", href: ROUTES.settlement },
    ],
  },
  {
    id: "product",
    title: "Full offense, full defense, fair settlement — in a sealed two-party room",
    body: [
      "Earlier online-arbitration attempts struggled because pre-LLM systems could not read messy contracts and evidence cheaply or fairly. Causius runs a symmetric three-step loop: build Party A's strongest grounded offense, build Party B's strongest grounded defense, then step back as a neutral analyst to propose concrete, non-binding settlement options and a ready-to-review term sheet.",
      "In two-party sealed rooms, Party A and Party B submit privately via capability links stored in URL fragments (#token=..., never in server logs). Neither party sees the other's raw notes. Personal data is redacted before reaching an AI model, and acceptance is double-blind until both parties independently pick the same option.",
      "When a dispute truly needs a human, Causius hands the already-organised record directly to a law firm, mediator, or lawyer checked against the public register.",
    ],
    links: [
      { label: "Inspect the worked startup example", href: ROUTES.settlement },
      { label: "See security & encryption model", href: ROUTES.security },
      { label: "Browse the helper directory", href: ROUTES.helpers },
    ],
  },
  {
    id: "markets",
    title: "Why cross-border and multi-market first",
    body: [
      "AI-first settlement wins wherever written contract density is high and traditional courts are too expensive, too slow, or in the wrong country.",
      "1. Cross-border commercial & remote work (stateless #1 wedge): when counterparties sit in different countries, local courts are practically unusable for mid-sized claims. Neutral AI settlement grounded in the written contract fills a vacuum no national court serves well.",
      "2. Common-law commercial hubs (England & Wales, Singapore, UAE DIFC, US Delaware/CA/NY): high hourly legal costs, massive venture and commercial contract density, and text-of-the-contract interpretation.",
      "3. Switzerland, Liechtenstein & Continental Europe: live official-statute reading already built in four languages (EN/DE/FR/IT), anchored in neutral arbitration hubs.",
      "4. High-growth, court-backlogged economies (India, Brazil, Mexico, Nigeria, Kenya): fast private settlement is often the only timely commercial remedy for founders and SMEs.",
    ],
    links: [
      { label: "Read how Causius is built", href: ROUTES.platform },
      { label: "Read the public roadmap", href: ROUTES.roadmap },
    ],
  },
  {
    id: "moat",
    title: "Why generic chatbots do not replace this",
    body: [
      "A general chatbot sends unredacted private contracts to third-party vendors, has no contract-embedded viral distribution clause, and routinely invents deadlines, statutes, and dollar penalties.",
      "Causius enforces strict grounding (source-backed official law readers, deterministic eval checks catching invented sums and dropped privacy placeholders, envelope encryption at rest, and cryptographic Ed25519 credential attestations).",
    ],
  },
  {
    id: "capital",
    title: "What early capital unlocks",
    body: [
      "1. Distribution partnerships: embed the Causius Clause into VC term-sheet stacks, startup incorporation templates, freelance marketplaces, and cross-border B2B platforms.",
      "2. Settlement execution & escrow: pair mutual double-blind sign-off with optional neutral escrow release (fiat and Bitcoin via OrangeCat) so agreed settlements actually close in minutes.",
      "3. Priority jurisdiction packs & independent security review: wire official commercial statute/precedent readers for England & Wales, Singapore, US Delaware/CA, and EU hubs, alongside a third-party security audit.",
    ],
  },
];
