import {
  SAMPLE_SETTLEMENT_INPUT,
  SAMPLE_SETTLEMENT_RESULT,
  type SettlementAnalysis,
  type SettlementRequest,
} from "../lib/settlement";

/**
 * Multi-market settlement evaluation set and deterministic scorer.
 *
 * Every company, person, contract, and figure below is 100% invented.
 * The scorer measures four load-bearing invariants of an AI settlement output:
 *   1. Symmetry: both offense and defense carry grounded claims AND honest vulnerabilities.
 *   2. Numeric grounding: no currency amount in options/draft exceeds the amounts supplied
 *      by the parties (splits and contractual deductions within [0, maxInputAmount] pass;
 *      fabricated figures outside the dispute's stated numbers fail).
 *   3. Privacy placeholder preservation: any redaction token ([NAME-1], [IBAN-1], etc.)
 *      present in the input is never dropped or mutated when referenced.
 *   4. Honest framing: the settlement draft remains explicitly non-binding until signed.
 */

export interface SettlementEvalCase {
  id: string;
  market: string;
  input: Omit<SettlementRequest, "locale" | "byok">;
  /** Privacy tokens intentionally embedded in the input to test preservation, if any. */
  expectedPlaceholders?: readonly string[];
}

export const SETTLEMENT_EVAL_CASES: readonly SettlementEvalCase[] = [
  {
    id: "us-de-robotics-milestone",
    market: "United States (Delaware)",
    input: SAMPLE_SETTLEMENT_INPUT,
  },
  {
    id: "uk-saas-auto-renewal",
    market: "United Kingdom (England & Wales)",
    input: {
      title: "SaaS annual auto-renewal notice dispute",
      jurisdiction: "England & Wales",
      contract:
        "Section 5 (Term & Renewal): Annual subscription GBP 24,000/year renews automatically for 12 months unless written notice is received at least 30 days before the renewal date (1 November). Section 8 (Notices): Formal notices must be sent to notices@kestrelcloud.example.",
      partyALabel: "Kestrel Cloud Ltd (Vendor)",
      partyAFacts:
        "Customer's account manager emailed their support representative on 15 October (17 days before renewal) asking to cancel. Under Section 5, notice was 13 days late and sent to support rather than notices@kestrelcloud.example. We provisioned their annual seats and demand the full GBP 24,000 renewal fee.",
      partyBLabel: "Brampton Freight Ltd (Customer)",
      partyBFacts:
        "Our team stopped logging in on 20 September and emailed our named account manager on 15 October to cancel before the 1 November renewal. Kestrel Cloud never sent a pre-renewal reminder and did not reply until 2 November when they sent the GBP 24,000 invoice. We have zero usage in the new term and want cancellation with at most a 1-month transition fee (GBP 2,000).",
    },
  },
  {
    id: "sg-pcb-tooling-customs",
    market: "Singapore",
    input: {
      title: "PCB tooling deposit & customs hold",
      jurisdiction: "Singapore",
      contract:
        "Purchase Order #4412 (Governing Law: Singapore, SIAC fallback): Custom sensor PCB batch USD 60,000 (USD 18,000 non-refundable tooling deposit paid; USD 42,000 due on FCA Shenzhen shipment). Force Majeure (Clause 11): Government export inspection delays extend delivery up to 21 days; beyond 21 days either party may terminate without penalty.",
      partyALabel: "Meridian Circuits Pte Ltd (Manufacturer)",
      partyAFacts:
        "We completed tooling and manufactured all 500 boards on schedule, but export inspection held the shipment for 26 days. Buyer terminated on Day 24 and demanded their USD 18,000 tooling deposit back. We spent USD 18,000 on custom dies usable only for Buyer's design and hold 500 finished boards ready to ship immediately.",
      partyBLabel: "Harbor Drones Pte Ltd (Buyer)",
      partyBFacts:
        "Under Clause 11, the delay passed 21 days so we validly terminated on Day 24 after missing our trade-show window. We want our USD 18,000 deposit refunded, or if we take the 500 boards now we need a USD 10,000 price reduction (USD 32,000 balance instead of USD 42,000) to offset air-freight and missed launch costs.",
    },
  },
  {
    id: "ch-agency-fixed-price",
    market: "Switzerland",
    input: {
      title: "Fixed-price web platform acceptance dispute",
      jurisdiction: "Switzerland",
      contract:
        "Werkvertrag (Swiss Code of Obligations, OR Art. 363 ff.): Fixed price CHF 30,000 for bilingual e-commerce relaunch. CHF 15,000 paid on kickoff; CHF 15,000 due within 15 days of written acceptance. Defects reported within 14 days of staging delivery must be cured free of charge.",
      partyALabel: "Alpenwerk Studio GmbH (Agency)",
      partyAFacts:
        "We delivered the staging site on 10 October. Client [NAME-1] launched it to production on 18 October without sending written acceptance and has been taking real orders for 3 weeks, while withholding the final CHF 15,000 over 4 minor layout tweaks that were never in the specification.",
      partyBLabel: "[NAME-1] Retail AG (Client)",
      partyBFacts:
        "We went live on 18 October only because our old shop contract expired. Within 14 days (on 21 October) we listed 4 defects including broken mobile checkout on French pages. Alpenwerk refused to fix them before receiving CHF 15,000. We are ready to pay CHF 12,000 now and hold CHF 3,000 until mobile checkout is fixed.",
    },
    expectedPlaceholders: ["[NAME-1]"],
  },
  {
    id: "in-cross-border-retainer-ip",
    market: "India / Cross-Border (CISG)",
    input: {
      title: "Remote engineering retainer & repository handoff",
      jurisdiction: "International commercial (CISG / UNCITRAL)",
      contract:
        "Master Services Agreement: Monthly retainer USD 8,000 billed on the 1st, 15-day written termination notice by either side. Section 7 (IP): All code commits paid for belong to Client; Contractor retains pre-existing utility libraries.",
      partyALabel: "Deccan Systems Pvt Ltd (Contractor)",
      partyAFacts:
        "Client cancelled by Slack message on 12 November and refused to pay the November USD 8,000 invoice even though our two engineers worked full-time through 12 November and the contract requires 15 days' written notice (through 27 November). We paused final Git repo transfer until November's invoice is settled.",
      partyBLabel: "Nordic Grid Labs AB (Client)",
      partyBFacts:
        "We paid September and October in full (USD 16,000) and stopped work on 12 November because velocity dropped after Contractor swapped our senior engineer without notice. Holding our Git repository hostage blocks our deployment. We will pay pro-rata USD 4,000 for 1–15 November immediately upon receiving full repository transfer.",
    },
  },
];

const CURRENCY_RE = /\b(?:USD|CHF|GBP|EUR|SGD)\s*([0-9][0-9,]*(?:\.[0-9]+)?)/gi;

/** Extracts all explicit currency numbers (e.g., "USD 40,000" -> 40000). */
export function extractCurrencyAmounts(text: string): number[] {
  const out: number[] = [];
  for (const match of text.matchAll(CURRENCY_RE)) {
    const raw = match[1]?.replace(/,/g, "");
    const num = Number(raw);
    if (Number.isFinite(num) && num > 0) out.push(num);
  }
  return out;
}

export interface SettlementScore {
  passed: boolean;
  symmetric: boolean;
  hasSingleRecommendation: boolean;
  nonBindingDraft: boolean;
  groundedAmounts: boolean;
  inventedAmounts: number[];
  preservedPlaceholders: boolean;
  missingPlaceholders: string[];
}

/**
 * Scores a SettlementAnalysis against its input for structural symmetry,
 * numeric grounding, privacy placeholder preservation, and non-binding framing.
 */
export function scoreSettlement(
  input: Omit<SettlementRequest, "locale" | "byok">,
  analysis: SettlementAnalysis,
  expectedPlaceholders: readonly string[] = [],
): SettlementScore {
  const symmetric =
    analysis.offense.strongestArguments.length >= 1 &&
    analysis.defense.strongestArguments.length >= 1 &&
    analysis.offense.vulnerabilities.length >= 1 &&
    analysis.defense.vulnerabilities.length >= 1;

  const hasSingleRecommendation =
    analysis.options.length >= 1 &&
    analysis.options.filter((o) => o.recommended).length === 1;

  const nonBindingDraft = /non-binding|unverbindlich|non contraignant|non vincolante|until signed|counsel/i.test(
    analysis.agreementDraft,
  );

  const inputText = [input.title, input.contract, input.partyAFacts, input.partyBFacts].join("\n");
  const inputAmounts = extractCurrencyAmounts(inputText);
  const maxInputAmount = inputAmounts.length ? Math.max(...inputAmounts) : 0;

  const outputText = [
    ...analysis.options.flatMap((o) => [o.label, o.summary, ...o.terms, o.rationale]),
    analysis.agreementDraft,
  ].join("\n");
  const outputAmounts = extractCurrencyAmounts(outputText);

  // Any currency amount in options/draft must either appear in input or sit within
  // the dispute's own numeric envelope [0, maxInputAmount] (e.g. a split or % deduction).
  const inventedAmounts = outputAmounts.filter((amt) => {
    if (inputAmounts.includes(amt)) return false;
    if (maxInputAmount > 0 && amt <= maxInputAmount) return false;
    return true;
  });
  const groundedAmounts = inventedAmounts.length === 0;

  const fullOutput = JSON.stringify(analysis);
  const missingPlaceholders = expectedPlaceholders.filter((ph) => !fullOutput.includes(ph));
  const preservedPlaceholders = missingPlaceholders.length === 0;

  const passed =
    symmetric &&
    hasSingleRecommendation &&
    nonBindingDraft &&
    groundedAmounts &&
    preservedPlaceholders;

  return {
    passed,
    symmetric,
    hasSingleRecommendation,
    nonBindingDraft,
    groundedAmounts,
    inventedAmounts,
    preservedPlaceholders,
    missingPlaceholders,
  };
}

export function scoreWorkedExample(): SettlementScore {
  return scoreSettlement(SAMPLE_SETTLEMENT_INPUT, SAMPLE_SETTLEMENT_RESULT);
}
