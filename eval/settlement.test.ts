import { describe, expect, it } from "vitest";
import { SAMPLE_SETTLEMENT_INPUT, SAMPLE_SETTLEMENT_RESULT, SettlementRequestSchema } from "../lib/settlement";
import {
  extractCurrencyAmounts,
  scoreSettlement,
  scoreWorkedExample,
  SETTLEMENT_EVAL_CASES,
} from "./settlement";

describe("multi-market settlement eval set", () => {
  it("validates every invented multi-market dispute case across 5 global markets", () => {
    expect(SETTLEMENT_EVAL_CASES.length).toBeGreaterThanOrEqual(5);
    const markets = new Set(SETTLEMENT_EVAL_CASES.map((c) => c.market));
    expect(markets.size).toBe(SETTLEMENT_EVAL_CASES.length);
    for (const item of SETTLEMENT_EVAL_CASES) {
      expect(SettlementRequestSchema.safeParse(item.input).success, item.id).toBe(true);
    }
  });

  it("scores the built-in worked startup example as passing all invariants", () => {
    const score = scoreWorkedExample();
    expect(score.passed).toBe(true);
    expect(score.symmetric).toBe(true);
    expect(score.hasSingleRecommendation).toBe(true);
    expect(score.nonBindingDraft).toBe(true);
    expect(score.groundedAmounts).toBe(true);
    expect(score.inventedAmounts).toEqual([]);
  });

  it("catches hallucinated currency sums exceeding the dispute's stated amounts", () => {
    const hallucinated = {
      ...SAMPLE_SETTLEMENT_RESULT,
      agreementDraft: `${SAMPLE_SETTLEMENT_RESULT.agreementDraft}\nPenalty: USD 500,000.`,
    };
    const score = scoreSettlement(SAMPLE_SETTLEMENT_INPUT, hallucinated);
    expect(score.groundedAmounts).toBe(false);
    expect(score.inventedAmounts).toContain(500000);
    expect(score.passed).toBe(false);
  });

  it("catches asymmetric briefs that omit one party's vulnerabilities", () => {
    const oneSided = {
      ...SAMPLE_SETTLEMENT_RESULT,
      offense: { ...SAMPLE_SETTLEMENT_RESULT.offense, vulnerabilities: [] },
    };
    const score = scoreSettlement(SAMPLE_SETTLEMENT_INPUT, oneSided);
    expect(score.symmetric).toBe(false);
    expect(score.passed).toBe(false);
  });

  it("checks privacy placeholder preservation when redaction tokens are supplied", () => {
    const withPlaceholder = {
      ...SAMPLE_SETTLEMENT_RESULT,
      summary: "Client [NAME-1] withheld payment.",
    };
    const ok = scoreSettlement(SAMPLE_SETTLEMENT_INPUT, withPlaceholder, ["[NAME-1]"]);
    expect(ok.preservedPlaceholders).toBe(true);

    const dropped = scoreSettlement(SAMPLE_SETTLEMENT_INPUT, SAMPLE_SETTLEMENT_RESULT, ["[NAME-1]"]);
    expect(dropped.preservedPlaceholders).toBe(false);
    expect(dropped.missingPlaceholders).toEqual(["[NAME-1]"]);
  });

  it("extracts currency figures across USD, CHF, GBP, EUR, and SGD", () => {
    expect(extractCurrencyAmounts("Fee CHF 15,000, cap GBP 24,000, bonus USD 4,000.50")).toEqual([
      15000, 24000, 4000.5,
    ]);
  });
});
