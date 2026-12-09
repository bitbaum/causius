/**
 * Standard pre-arbitration AI settlement clauses for contracts and term sheets.
 *
 * A clause is a starting draft to review with counsel, never legal advice.
 * Every parameter is bounded and plain text so the generated clause can be
 * copied straight into a term sheet, founder agreement or commercial contract.
 */

export const CLAUSE_KINDS = ["termSheet", "founders", "commercial"] as const;
export type ClauseKind = (typeof CLAUSE_KINDS)[number];

export const CLAUSE_WINDOWS = [7, 14, 30] as const;
export type ClauseWindow = (typeof CLAUSE_WINDOWS)[number];

export const CLAUSE_FALLBACKS = ["arbitration", "court"] as const;
export type ClauseFallback = (typeof CLAUSE_FALLBACKS)[number];

export interface ClauseOptions {
  kind: ClauseKind;
  windowDays: ClauseWindow;
  fallback: ClauseFallback;
  jurisdiction: string;
}

export const JURISDICTION_PRESETS = [
  "International commercial (CISG / UNCITRAL)",
  "Switzerland",
  "England & Wales",
  "Singapore",
  "Delaware, USA",
  "New York, USA",
  "California, USA",
  "Hong Kong",
  "UAE (DIFC)",
  "Germany",
  "France",
  "Italy",
  "Netherlands",
  "Canada",
  "Estonia",
  "Cayman Islands",
  "India",
  "Brazil",
  "Mexico",
] as const;

export const DEFAULT_CLAUSE_OPTIONS: ClauseOptions = {
  kind: "termSheet",
  windowDays: 14,
  fallback: "arbitration",
  jurisdiction: "International commercial (CISG / UNCITRAL)",
};

const SCOPE_LINE: Record<ClauseKind, string> = {
  termSheet:
    "any dispute, claim, or disagreement arising out of or relating to this Term Sheet or the resulting financing documents",
  founders:
    "any dispute, claim, or deadlock arising out of or relating to this Agreement, equity vesting, roles, or company governance",
  commercial:
    "any dispute, claim, or disagreement arising out of or relating to this Agreement, deliverables, invoicing, or payment",
};

const FALLBACK_LINE: Record<ClauseFallback, string> = {
  arbitration:
    "only if the dispute remains unresolved after that period may either party initiate binding arbitration under the governing arbitration rules",
  court:
    "only if the dispute remains unresolved after that period may either party bring an action in a court of competent jurisdiction",
};

/**
 * Generates a plain-English first-line AI settlement clause ready to review
 * with counsel and paste into an agreement.
 */
export function buildSettlementClause(raw: ClauseOptions): string {
  const jurisdiction = raw.jurisdiction.trim() || "[Governing Law / Jurisdiction]";
  const days = CLAUSE_WINDOWS.includes(raw.windowDays) ? raw.windowDays : 14;
  const scope = SCOPE_LINE[raw.kind];
  const fallback = FALLBACK_LINE[raw.fallback];

  return [
    "AI-Assisted First-Line Settlement.",
    `Before commencing formal arbitration or litigation regarding ${scope}, the parties agree to submit the governing agreement and each party's concise statement of facts, supporting documents, and desired outcome to Causius AI Settlement (causius.orangecat.ch/settlement) within ${days} calendar days of written notice of a dispute.`,
    "Causius will prepare a symmetric analysis of both positions and a non-binding fair settlement proposal grounded in the submitted contract and facts. The parties agree to review the proposal in good faith for seven (7) calendar days; any settlement becomes binding only upon written signature by both parties.",
    `All submissions and proposals under this clause are confidential settlement communications and inadmissible as admissions of liability; ${fallback} (governing law: ${jurisdiction}). Nothing in this clause prevents either party from seeking urgent injunctive or equitable relief to protect intellectual property or confidential information.`,
  ].join("\n\n");
}
