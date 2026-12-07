import { describe, expect, it } from "vitest";
import { answerProblems, makesLegalClaim } from "./answer-check";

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
