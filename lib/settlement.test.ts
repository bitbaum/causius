import { describe, expect, it } from "vitest";
import {
  analyzeSettlement,
  buildSettlementMessages,
  SAMPLE_SETTLEMENT_INPUT,
  SAMPLE_SETTLEMENT_RESULT,
  SettlementAnalysisSchema,
  SettlementRequestSchema,
  settlementFromReply,
} from "./settlement";

describe("settlement schemas and worked example", () => {
  it("validates the built-in worked example cleanly", () => {
    expect(SettlementRequestSchema.safeParse(SAMPLE_SETTLEMENT_INPUT).success).toBe(true);
    expect(SettlementAnalysisSchema.safeParse(SAMPLE_SETTLEMENT_RESULT).success).toBe(true);
    expect(SAMPLE_SETTLEMENT_RESULT.options.filter((o) => o.recommended)).toHaveLength(1);
  });

  it("rejects empty or too-short party statements", () => {
    const res = SettlementRequestSchema.safeParse({
      partyAFacts: "short",
      partyBFacts: "also short",
    });
    expect(res.success).toBe(false);
  });

  it("includes both parties and the contract in the symmetric prompt", () => {
    const req = SettlementRequestSchema.parse(SAMPLE_SETTLEMENT_INPUT);
    const messages = buildSettlementMessages(req);
    expect(messages).toHaveLength(2);
    expect(messages[0]?.role).toBe("system");
    expect(messages[0]?.content).toContain("FULL OFFENSE");
    expect(messages[0]?.content).toContain("FULL DEFENSE");
    expect(messages[0]?.content).toContain("non-binding settlement proposal");
    const userText = String(messages[1]?.content);
    expect(userText).toContain("<contract>");
    expect(userText).toContain("<party_a");
    expect(userText).toContain("<party_b");
  });

  it("parses JSON wrapped in prose and enforces one recommended option", () => {
    const payload = {
      ...SAMPLE_SETTLEMENT_RESULT,
      options: SAMPLE_SETTLEMENT_RESULT.options.map((o) => ({ ...o, recommended: false })),
    };
    const parsed = settlementFromReply(`Here is the analysis:\n${JSON.stringify(payload)}\nDone.`);
    expect(parsed).not.toBeNull();
    expect(parsed?.options[0]?.recommended).toBe(true);
    expect(parsed?.id).not.toBe(SAMPLE_SETTLEMENT_RESULT.id);
  });

  it("returns not_configured when no free vendor key is set and no own key is sent", async () => {
    const req = SettlementRequestSchema.parse(SAMPLE_SETTLEMENT_INPUT);
    const out = await analyzeSettlement(req, { env: {} });
    expect(out).toEqual({ ok: false, error: "not_configured" });
  });

  it("returns bad_own_model for an invalid own-model payload", async () => {
    const req = SettlementRequestSchema.parse({
      ...SAMPLE_SETTLEMENT_INPUT,
      byok: { provider: "unknown-vendor", apiKey: "abc" },
    });
    const out = await analyzeSettlement(req, { env: {} });
    expect(out).toEqual({ ok: false, error: "bad_own_model" });
  });
});
