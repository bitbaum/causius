import { describe, expect, it } from "vitest";
import { buildSettlementClause, CLAUSE_KINDS, DEFAULT_CLAUSE_OPTIONS } from "./clause";

describe("buildSettlementClause", () => {
  it("includes the review window, jurisdiction, confidentiality, and carve-out", () => {
    const clause = buildSettlementClause(DEFAULT_CLAUSE_OPTIONS);
    expect(clause).toContain("14 calendar days");
    expect(clause).toContain("International commercial (CISG / UNCITRAL)");
    expect(clause).toContain("non-binding fair settlement proposal");
    expect(clause).toContain("inadmissible as admissions of liability");
    expect(clause).toContain("urgent injunctive or equitable relief");
    expect(clause).toContain("binding arbitration");
  });

  it("switches cleanly between arbitration and court fallbacks", () => {
    const clause = buildSettlementClause({
      kind: "commercial",
      windowDays: 30,
      fallback: "court",
      jurisdiction: "Switzerland",
    });
    expect(clause).toContain("30 calendar days");
    expect(clause).toContain("court of competent jurisdiction");
    expect(clause).toContain("Switzerland");
  });

  it("falls back to an explicit placeholder when jurisdiction is blank", () => {
    const clause = buildSettlementClause({
      ...DEFAULT_CLAUSE_OPTIONS,
      jurisdiction: "   ",
    });
    expect(clause).toContain("[Governing Law / Jurisdiction]");
  });

  it("produces distinct scope text for every contract kind", () => {
    const outputs = CLAUSE_KINDS.map((kind) =>
      buildSettlementClause({ ...DEFAULT_CLAUSE_OPTIONS, kind }),
    );
    expect(new Set(outputs).size).toBe(CLAUSE_KINDS.length);
  });
});
