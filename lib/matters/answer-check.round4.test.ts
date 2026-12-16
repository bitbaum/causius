import { describe, expect, it } from "vitest";
import { answerProblems, inventedDateLines, makesLegalClaim, repairPrompt, withoutInventedDates } from "./answer-check";

/** Dogfood round 4: fresh synthetic answers only. */

describe("citations only for legal claims (item 12)", () => {
  // QA's B (Muster Telecom, CHF 49.90): a practical answer and letter, no legal claim.
  const PRACTICAL =
    "I drafted a short, polite reply to Muster Telecom asking them to explain the invoice and to confirm the amount in writing. Send it by email this week and keep a copy of what you send. If they answer, upload their reply here and we will look at it together. Keep the original invoice and your bank statement for the month so you can compare the figures, and note the date you sent the reply in this matter so that we can follow up on it.";
  const base = { toolNames: ["draft_document"], sources: 0, canResearch: true };

  it("a practical answer with no legal claim has no problems", () => {
    expect(makesLegalClaim(PRACTICAL)).toBe(false);
    expect(answerProblems(PRACTICAL, base)).toEqual([]);
    // Sources read but nothing cited: practical advice is not uncited.
    expect(answerProblems(PRACTICAL, { ...base, sources: 2 })).toEqual([]);
  });

  it("an answer that states a right under the law is a legal claim", () => {
    expect(makesLegalClaim("Under Swiss law you are entitled to get the money back.")).toBe(true);
    expect(makesLegalClaim("Nach Schweizer Recht haben Sie Anspruch auf Rückerstattung.")).toBe(true);
    expect(makesLegalClaim("Selon la loi, vous avez droit au remboursement.")).toBe(true);
    expect(makesLegalClaim("Per legge ha diritto al rimborso.")).toBe(true);
    expect(makesLegalClaim("OR Art. 62 governs this.")).toBe(true);
    const claim = `Under Swiss law you are entitled to a refund of what was charged twice. ${PRACTICAL}`;
    expect(answerProblems(claim, { ...base, sources: 2 })).toContain("uncited");
  });
});

describe("invented dates in the checklist (item 9c)", () => {
  const ctx = { toolNames: [], sources: 1, today: "2026-12-07", own: ["The landlord wrote on 20 November 2026."], itemDates: ["2026-12-01"] };
  it("flags a period or a date nobody stated", () => {
    expect(answerProblems("Within 2 days: call the landlord.", ctx)).toContain("invented_date");
    expect(answerProblems("Next steps:\n- By 2026-12-14: send the reply.", ctx)).toContain("invented_date");
    expect(inventedDateLines("Next steps:\n- By 2026-12-14: send the reply.", ctx)).toEqual(["- By 2026-12-14: send the reply."]);
  });
  it("accepts a date computed from a rule named on the line, a recorded date, or the person's own date", () => {
    expect(answerProblems("- 2 days before the deadline of 1 Dec (recorded): send the letter.", ctx)).not.toContain("invented_date");
    expect(answerProblems("- By 2026-12-01: reply (recorded).", ctx)).not.toContain("invented_date");
    expect(answerProblems("- By 2026-12-14: send the reply.", { ...ctx, own: ["Please answer by 14 December 2026."] })).not.toContain("invented_date");
    // Without item dates the check is not asked for (older callers).
    expect(answerProblems("Within 2 days: call the landlord.", { toolNames: [], sources: 1 })).not.toContain("invented_date");
  });
  it("has a repair line, and strips the date when the repair did not help", () => {
    expect(repairPrompt(["invented_date"])).toMatch(/drop it or name the rule it comes from/);
    expect(withoutInventedDates("Within 2 days: call the landlord.\n- By 2026-12-14: send the reply.", ctx)).toBe("Call the landlord.\n- Send the reply.");
  });
});
