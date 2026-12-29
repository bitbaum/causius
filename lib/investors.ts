import { SETTLEMENT_EVAL_CASES } from "../eval/settlement";
import { locales } from "../i18n/routing";
import { JURISDICTION_PRESETS } from "./clause";
import { COUNTRIES, MARKETS } from "./jurisdictions";
import { TRANSLATION_LANGUAGES } from "./languages";
import type { SolonCoverageSummary } from "./law/solon";
import { EXTERNAL, ROUTES } from "./routes";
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
  /** Where the reader can check it on the web. Absent for a file: the repository link is hidden (see EXTERNAL.repo). */
  links?: readonly string[];
}

export interface InvestorSection {
  id: string;
  title: string;
  body: readonly string[];
  links?: readonly { label: string; href: string }[];
}

/** `coverage` is Solon's live count; without it the row says so and gives no number. */
export function investorMetrics(coverage: SolonCoverageSummary | null): readonly InvestorMetric[] {
  return [
  {
    label: "Live at",
    value: "causius.orangecat.ch",
    verify: "/settlement and /clause",
    links: [ROUTES.settlement, ROUTES.clause],
  },
  {
    label: "Built since",
    value: "10 September 2026",
    verify: "git log",
  },
  {
    label: "Flagship settlement wedge",
    value: "Symmetric Offense + Defense -> Fair Settlement + drop-in contract clause",
    verify: "/settlement and /clause",
    links: [ROUTES.settlement, ROUTES.clause],
  },
  {
    label: "Confidentiality architecture",
    value: "Per-room & per-matter AES-256-GCM vault isolation, single-use invites, recognised personal details masked before an AI model reads the text",
    verify: "lib/settlement-rooms.ts, lib/redact.ts and lib/crypto.ts",
  },
  {
    label: "Global commercial hub presets",
    value: `${JURISDICTION_PRESETS.length} global hubs (CISG/UNCITRAL, CH, UK, SG, US, HK, UAE DIFC, EU, LatAm, IN) + custom`,
    verify: "/clause",
    links: [ROUTES.clause],
  },
  {
    label: "Official statute backbone",
    value: coverage
      ? `Solon API integration: ${coverage.totalActs.toLocaleString("en-US")} acts from ${coverage.authoritiesWithText} authorities, counted by Solon now`
      : "Solon API integration; Solon's count could not be read just now",
    verify: "Solon coverage",
    links: [`${EXTERNAL.solon}/api/v1/law/coverage`],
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
    verify: "/settings",
    links: [ROUTES.settings],
  },
  {
    label: "Commercial stage",
    value: "Pre-revenue: settlement workbench, sealed two-party rooms, clause builder, profile hub, and matter engine live",
    verify: "/roadmap",
    links: [ROUTES.roadmap],
  },
  ];
}

export const INVESTOR_SECTIONS: readonly InvestorSection[] = [
  {
    id: "wedge",
    title: "The viral distribution wedge: embed AI settlement inside contracts",
    body: [
      "Causius does not sell seats to law firms. Its distribution channel is a one-paragraph first-line settlement clause that can be copied into VC term sheets, founder agreements, SAFEs, and B2B contracts.",
      "The thesis, not yet shown: a contract carrying the Causius Clause would bring both counterparties to Causius when a disagreement occurs, before anyone retains litigators or pays arbitration filing fees.",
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
      "Causius runs a symmetric three-step loop: build Party A's strongest grounded offense, build Party B's strongest grounded defense, then step back as a neutral analyst to propose concrete, non-binding settlement options and a ready-to-review term sheet.",
      "In two-party sealed rooms, Party A and Party B submit privately via keys kept in URL fragments (never in server logs). Party B's invite works once: opening it creates a key Party A never sees. Neither party sees the other's raw notes. Personal details we recognise are masked before the text reaches an AI model, and acceptance is double-blind until both parties independently pick the same option.",
      "When a dispute needs a human, a party can share the already-organised record with a provider from the directory. The directory is open and nobody is listed in it yet.",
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
      "Our working assumption, not a measured result: AI-first settlement fits where the contract is written down and going to court costs more than the claim is worth to either side. The order below is where we would test it first.",
      "1. Cross-border commercial and remote work: the counterparties sit in different countries, so a settlement grounded in the written contract does not start with choosing a court.",
      "2. Common-law commercial hubs (England & Wales, Singapore, UAE DIFC, US Delaware/CA/NY): the clause builder has presets for them; a reader for their official law is not built yet.",
      "3. Switzerland and Liechtenstein: live official-statute reading is built, with the interface in four languages (EN/DE/FR/IT).",
      "4. India, Brazil, Mexico, Nigeria and Kenya: candidate markets we have not tested.",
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
      "What Causius does that a general chat window does not do by itself: it replaces the personal details it finds in a text before a model reads it, ships a contract clause that leads both parties to the same room, and checks its own answers before showing them.",
      "Causius enforces strict grounding (source-backed official law readers, deterministic eval checks catching invented sums and dropped privacy placeholders, envelope encryption at rest, and cryptographic Ed25519 credential attestations).",
    ],
  },
  {
    id: "capital",
    title: "What early capital unlocks",
    body: [
      "1. Distribution partnerships: embed the Causius Clause into VC term-sheet stacks, startup incorporation templates, freelance marketplaces, and cross-border B2B platforms.",
      "2. Settlement execution & escrow: pair mutual double-blind sign-off with optional neutral escrow release (fiat and Bitcoin via OrangeCat) so an agreed settlement can also be paid there.",
      "3. Priority jurisdiction packs & independent security review: wire official commercial statute/precedent readers for England & Wales, Singapore, US Delaware/CA, and EU hubs, alongside a third-party security audit.",
    ],
  },
];
