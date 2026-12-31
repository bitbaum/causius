import type { CapabilityKey } from "../capabilities";

/**
 * WHERE EACH FEATURE STANDS UNDER SWISS LAW: the one place it is decided.
 *
 * The back office shows this table (/manage/compliance). A page whose feature is
 * `not_yet` shows the reader the gap (components/site/ComplianceNotice.tsx, the
 * short wording in messages/<locale>.json under `Compliance.gap`). A test fails
 * when a feature flag, a capability or a page is missing here.
 *
 * Statuses come from our own assessment of 31 December 2026. No licensed
 * lawyer has reviewed any of it, so nothing is `compliant`, and nothing may
 * become so without one: `reviewedBy` is required for that status.
 *
 *   compliant  a licensed lawyer confirmed it
 *   not_yet    a known gap remains
 *   unknown    not established. With `byDesign`, the written design holds the
 *              safeguards, but it is not built or not checked end to end.
 */
export type ComplianceStatus = "compliant" | "not_yet" | "unknown";

type Review = { status: "compliant"; reviewedBy: string; reviewedOn: string } | { status: "not_yet" } | { status: "unknown"; byDesign?: boolean };

export type ComplianceEntry = Review & {
  id: string;
  feature: string;
  /** Statutes the assessment rests on; null where none was made. */
  legalBasis: string | null;
  gap: string;
  closes: string;
  /** The environment variable that turns it on ("1"). Without one it is either live or not built. */
  flag?: string;
  /** Whether there is anything to use today. */
  built: boolean;
  capabilities?: readonly CapabilityKey[];
};

export const ASSESSED_ON = "2026-12-31";

const LAWYER = "review by a licensed lawyer";

export const COMPLIANCE = [
  {
    id: "aliases", feature: "Switchable identifiers and alias layer", status: "unknown", byDesign: true, built: false, flag: "CAUSIUS_ANALYSIS_V2",
    legalBasis: "DSG 6, 7, 8, 31; BGFA 13; GDPR 5, 25, 32",
    gap: "Missed mentions can reveal identities; pseudonymised data remains personal data.",
    closes: `Leak check and renaming tests across views, AI prompts and exports; an encrypted identity vault; ${LAWYER}.`,
  },
  {
    id: "settlement-rooms", feature: "Two-party settlement rooms", status: "not_yet", built: true,
    legalBasis: "DSG 6, 7, 8, 30(2)(c), 31; BGFA 13; StGB 321; GDPR 5, 25, 32",
    gap: "Rules for sharing third-party and sensitive content are not built, and isolation between rooms is not verified.",
    closes: `Cross-room isolation tests; third-party redaction by default; a recorded justification before sensitive content is shared; ${LAWYER}.`,
  },
  {
    id: "dispute-rooms", feature: "Dispute rooms with an invited advisor", status: "not_yet", built: true, flag: "CAUSIUS_CASE_SPACE",
    legalBasis: "DSG 6, 7, 8, 30(2)(c), 31; BGFA 13; StGB 321; GDPR 5, 25, 32",
    gap: "Isolation between the people in a room and limits on what the AI sees are not verified; sharing rules for third-party content are not built.",
    closes: `Role and AI-context isolation tests; third-party redaction by default; ${LAWYER}.`,
  },
  {
    id: "invitations", feature: "Inviting lawyers, advisors, assistants, witnesses and experts", status: "not_yet", built: true, capabilities: ["marketplace"],
    legalBasis: "BGFA 12, 13; StGB 307, 317, 321; ZPO 68(2); OR 14, 33 ff., 394 ff.; UWG 3; DSG 9",
    gap: "Contracts with AI and cloud providers as auxiliaries are not confirmed; witness, expert and assistant scopes and the power-of-attorney gate are not built.",
    closes: `Signed auxiliary contracts; a register check behind every lawyer badge; tests of role scopes, the Liechtenstein block, revocation and the power of attorney; ${LAWYER}.`,
  },
  {
    id: "autonomy", feature: "Autonomy settings and outward approvals", status: "unknown", byDesign: true, built: true, capabilities: ["approvals"],
    legalBasis: "OR 14, 33 ff., 396, 397, 400; BGFA 12; ZPO 68",
    gap: "No test yet shows that every outward act needs the recorded approval or power of attorney it requires.",
    closes: `Tests of approval records and instant revocation; no act-for-me in sensitive matters; ${LAWYER}.`,
  },
  {
    id: "arbitration", feature: "Arbitration rooms", status: "not_yet", built: false, flag: "CAUSIUS_PROCEDURES",
    legalBasis: "ZPO 35, 353 ff., 354, 358, 361(4), 363, 373(4), 389 ff.; IPRG 176 ff., 177, 178, 182(3), 190; OR 396(3); EU AI Act Annex III no. 8",
    gap: "Arbitrability checks, conflict disclosures, consumer consent after the dispute and per-seat enforceability notes are not built.",
    closes: `Those checks, with tests; signed clauses stored with versions; AI kept out of decisions; ${LAWYER}.`,
  },
  {
    id: "mediation", feature: "Mediation", status: "unknown", byDesign: true, built: false, flag: "CAUSIUS_PROCEDURES",
    legalBasis: "ZPO 213–218; DSG 7, 8; BGFA 13",
    gap: "Isolation of mediation content is not tested; nothing stops one person acting as mediator and arbitrator without written agreement.",
    closes: `Isolation tests; every party's written agreement for dual roles; settlements labelled as contracts pending court approval; ${LAWYER}.`,
  },
  {
    id: "forum-directory", feature: "Forum directory, ombudsmen and opt-in courts", status: "not_yet", built: false, flag: "CAUSIUS_PROCEDURES",
    legalBasis: "UWG 3; OR 41; ZPO 35; IPRG 176 ff.; GDPR 5; EU Directive 93/13",
    gap: "Three directory entries are unverified, and enforcement abroad is not fully checked.",
    closes: `Verify or flag those entries; recheck quarterly; an enforceability note per seat; ${LAWYER}.`,
  },
  {
    id: "scope", feature: "Commercial, consumer and non-commercial scope", status: "unknown", built: false,
    legalBasis: "ZPO 35, 361(4); OR 19, 20, 354; UWG 3; IPRG 116 ff.; DSG 6",
    gap: "It is not settled which non-commercial disputes, including those involving minors or criminal law, can be offered to general users.",
    closes: "A lawyer's review of each matter category; criminal and other non-arbitrable matters blocked from private decisions.",
  },
  {
    id: "chat-import", feature: "Chat import and parsers", status: "not_yet", built: false, flag: "CAUSIUS_ANALYSIS_V2",
    legalBasis: "StGB 179bis–179novies; ZPO 152(2), 157, 177, 178; DSG 5(c), 6, 31; GDPR 9, 10",
    gap: "Parsers, native-media retention, lawful-source confirmation and admissibility notices are not built.",
    closes: `Build them; keep the native export, media and metadata; say that exports can be edited or incomplete; ${LAWYER}.`,
  },
  {
    id: "evidence-integrity", feature: "Evidence integrity, hashes and chain of custody", status: "unknown", byDesign: true, built: false, flag: "CAUSIUS_ANALYSIS_V2",
    legalBasis: "ZPO 157, 177, 178; DSG 6, 8; GDPR 5, 17, 32",
    gap: "Hashing, canonicalisation and deletion are untested; immutability must be reconciled with deletion.",
    closes: `Tamper tests; a tested deletion procedure for the whole matter; the limits of hashes shown in every view and export; ${LAWYER}.`,
  },
  {
    id: "timeline", feature: "Timeline of imported evidence", status: "unknown", byDesign: true, built: false, flag: "CAUSIUS_ANALYSIS_V2",
    legalBasis: "DSG 6; ZPO 157, 177; GDPR 5",
    gap: "Time-zone and date-order errors, and wrong screenshot matches, have not been tested.",
    closes: `Tests with invented exports in several locales; uncertain or disputed events marked; ${LAWYER}.`,
  },
  {
    id: "contact-metrics", feature: "Initiation, response, burst and time-of-day metrics", status: "unknown", byDesign: true, built: false, flag: "CAUSIUS_ANALYSIS_V2",
    legalBasis: "DSG 5(f), 5(g), 6, 21, 31; StGB 173 ff.; GDPR 5, 22",
    gap: "Symmetry and confidence display are untested; the profiling classification is unreviewed.",
    closes: `Symmetry tests that swap the parties; the metrics in the impact assessment; method and confidence shown; ${LAWYER}.`,
  },
  {
    id: "phrase-frequency", feature: "Phrase and n-gram frequency", status: "unknown", byDesign: true, built: false, flag: "CAUSIUS_ANALYSIS_V2",
    legalBasis: "DSG 5(f), 5(g), 6, 21; StGB 173 ff.; GDPR 5, 9",
    gap: "Language coverage and false matches are unverified.",
    closes: `An evaluation per language; rates beside counts; human review before sharing; ${LAWYER}.`,
  },
  {
    id: "wording-flags", feature: "Flags for conditional statements and similar wording", status: "not_yet", built: false, flag: "CAUSIUS_ANALYSIS_V2",
    legalBasis: "DSG 5(g), 6, 21, 22; StGB 173 ff.; EU AI Act 5, 6, 50, Annex III no. 8; GDPR 22, 35",
    gap: "Calibration and the review queue do not exist; the risk class under the EU AI Act and the DSG profiling rules is not assessed.",
    closes: `Calibration and mandatory human review on invented or licensed data; the impact and AI Act assessments; labels kept from the other party; ${LAWYER}.`,
  },
  {
    id: "model-providers", feature: "Model providers used for analysis", status: "not_yet", built: true, capabilities: ["letters", "models"],
    legalBasis: "BGFA 13; StGB 321; DSG 8, 9, 16, 19; GDPR 28, 44 ff.; EU AI Act 50",
    gap: "Not confirmed that every model provider, free ones included, meets the conditions for auxiliaries; masking is not complete.",
    closes: `A list of providers and locations; contracts with no training and limited retention; masking tested before any AI call; ${LAWYER}.`,
  },
  {
    id: "fairness", feature: "Fairness controls and sharing of analysis", status: "unknown", byDesign: true, built: false, flag: "CAUSIUS_ANALYSIS_V2",
    legalBasis: "DSG 5(g), 6, 30, 31; StGB 173 ff.; ZPO 216",
    gap: "No end-to-end test proves that one side's analysis never reaches the other.",
    closes: `Tests that unreviewed results cannot be filed or shared, and that analysis is never shown to the other side by itself; ${LAWYER}.`,
  },
  {
    id: "evidence-export", feature: "Evidence index and court-ready PDF", status: "unknown", byDesign: true, built: false, flag: "CAUSIUS_ANALYSIS_V2",
    legalBasis: "ZPO 152, 157, 177, 178, 216; DSG 6, 7, 30(2)(c), 31; StGB 173 ff.",
    gap: "The export is not built; PDF metadata or missed redactions could leak data.",
    closes: `True redaction and metadata removal, tested; mediation content excluded; human review and approval; ${LAWYER}.`,
  },
  {
    id: "safety-mode", feature: "Safety mode and quick exit", status: "unknown", built: false,
    legalBasis: "DSG 7, 8; GDPR 25, 32; ZGB 28b",
    gap: "No acceptance test yet for local data, notifications or browser history after a quick exit.",
    closes: "Those tests, on desktop and phone, before sensitive matters open.",
  },
  {
    id: "hosting", feature: "Hosting, encryption, revocation and deletion", status: "not_yet", built: true, capabilities: ["matters"],
    legalBasis: "DSG 6(4), 8, 9, 16, 22, 24; BGFA 13; GDPR 17, 28, 32, 33, 44 ff.",
    gap: "No data protection impact assessment is completed; retention periods and backup locations are not confirmed.",
    closes: `Complete the assessment; document retention, backups and subprocessors; test revocation and deletion; ${LAWYER}.`,
  },
  {
    id: "abuse-prevention", feature: "Abuse prevention", status: "unknown", built: false,
    legalBasis: "StGB 173 ff., 179bis–179novies, 180, 181; DSG 6, 30, 31; ZGB 28; OR 19, 20",
    gap: "Abuse reporting and enforcement are only designed; the duty to act on reports in encrypted matters is unresolved.",
    closes: `The red-team list before launch; terms and a reporting process; ${LAWYER}.`,
  },
  {
    id: "encrypted-vault", feature: "End-to-end encrypted sensitive matters", status: "not_yet", built: false, flag: "CAUSIUS_E2EE_VAULT",
    legalBasis: "DSG 5(c), 6, 7, 8, 9, 16, 22, 30(2)(c), 31; BGFA 13; StGB 321; GDPR 9, 25, 32",
    gap: "End-to-end encryption is not built; matters today are sealed with a key the server holds.",
    closes: `Every acceptance criterion passed before the first upload, with an independent crypto review and an impact assessment; ${LAWYER}.`,
  },
  {
    id: "sensitive-general", feature: "Sensitive matters for general users", status: "not_yet", built: false,
    legalBasis: "DSG 5(c), 6, 22, 30(2)(c); BGFA 13; StGB 321; ZPO 68; GDPR 9, 10",
    gap: "Closed by design; no lawyer has signed off and there is no impact assessment.",
    closes: "Stays switched off until both exist, with a lawyer in the room and no act-for-me.",
  },
  {
    id: "marketing", feature: "Whitepaper, marketing and public showcases", status: "not_yet", built: false,
    legalBasis: "UWG 3; DSG 6, 31; BGFA 12, 13; StGB 321; EU AI Act 50",
    gap: "Drafts are unreviewed; no licensed lawyer has read them.",
    closes: "Invented data only; every claim checked against what is built; a lawyer's review and the owner's approval before anything is published.",
  },
  {
    id: "police-contact", feature: "Rights during a police contact", status: "unknown", built: true, flag: "CAUSIUS_POLICE_CONTACT",
    legalBasis: null,
    gap: "The text has not been reviewed by a licensed Swiss defence lawyer.",
    closes: "That review, before it is switched on.",
  },
  {
    id: "unassessed", feature: "Domain check, reading the law, and the planned company, contract and firm tools", status: "unknown", built: true,
    capabilities: ["domains", "law", "formation", "contracts", "firms"],
    legalBasis: null,
    gap: "Not part of the assessment of 31 December 2026.",
    closes: "An assessment of each.",
  },
] as const satisfies readonly ComplianceEntry[];

export type FeatureId = (typeof COMPLIANCE)[number]["id"];

/**
 * Which features each page of the site puts in front of a reader. The key is
 * the page's folder under app/[locale]. An empty list says somebody looked: the
 * page only informs, or holds nothing assessed. A new page must be added here.
 */
export const SCREENS = {
  "": [],
  account: ["hosting"],
  "auth/error": [],
  cases: [],
  "cases/[id]": ["model-providers"],
  "cases/new": ["model-providers"],
  changelog: [],
  clause: [],
  ecosystem: [],
  "for-clients": [],
  "for-lawyers": [],
  helper: ["invitations", "hosting"],
  helpers: ["invitations"],
  "helpers/[id]": ["invitations"],
  investors: [],
  "manage/[[...screen]]": [],
  matters: ["model-providers", "hosting"],
  "matters/[id]": ["model-providers", "hosting", "dispute-rooms"],
  "matters/invite/[id]": ["invitations", "dispute-rooms"],
  platform: [],
  review: [],
  rights: ["police-contact"],
  roadmap: [],
  security: [],
  settings: [],
  settlement: ["model-providers"],
  "settlement/room/[id]": ["settlement-rooms", "model-providers", "hosting"],
  "sign-in": [],
  "sign-up": [],
  stopped: ["police-contact"],
  verify: [],
} as const satisfies Record<string, readonly FeatureId[]>;

export type ScreenPath = keyof typeof SCREENS;

const ENTRIES: readonly ComplianceEntry[] = COMPLIANCE;

export function entryOf(id: FeatureId): ComplianceEntry {
  return ENTRIES.find((e) => e.id === id)!;
}

type Env = Readonly<Record<string, string | undefined>>;

/** `live`, `off` behind its flag, `on` behind its flag, or not built. For the back office. */
export function stateOf(entry: ComplianceEntry, env: Env = process.env): "live" | "on" | "off" | "not_built" {
  if (!entry.built) return "not_built";
  if (!entry.flag) return "live";
  return env[entry.flag] === "1" ? "on" : "off";
}

/** The features on a page whose gap the reader is told: `not_yet`, and in use here now. */
export function gapsOn(screen: ScreenPath, env: Env = process.env): FeatureId[] {
  return SCREENS[screen].filter((id) => {
    const entry = entryOf(id);
    return entry.status === "not_yet" && ["live", "on"].includes(stateOf(entry, env));
  });
}
