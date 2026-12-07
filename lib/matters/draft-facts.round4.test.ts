import { describe, expect, it } from "vitest";
import { factsRefusal, inventedFacts } from "./draft-facts";

/** Dogfood round 4, item 2b: reasons and motives the person did not state. Fresh synthetic texts. */
const src = (own: string[] = ["I was charged twice for the cloud service and want the second charge back."]) => ({
  own,
  tools: [],
  recordedDates: [],
  today: "2026-12-07",
});

describe("invented reasons (item 2b)", () => {
  it("refuses the live reason (7 Dec), with the rewrite line", () => {
    const body = "Dear Sir or Madam,\n\nPlease confirm the refund by 18 December, as we need to reconcile our accounts for the upcoming fiscal period.\n\nKind regards";
    const found = inventedFacts(body, src());
    expect(found.some((f) => f.startsWith("reason:"))).toBe(true);
    expect(factsRefusal(found)).toMatch(/do not give reasons or motives the person did not state/i);
  });

  it.each([
    "Bitte bestätigen Sie die Rückzahlung, da wir die Buchhaltung für das neue Geschäftsjahr abschliessen müssen.",
    "Merci de confirmer le remboursement, car nous devons clôturer notre comptabilité annuelle prochainement.",
    "Vi prego di confermare il rimborso, poiché dobbiamo chiudere la contabilità annuale entro breve.",
  ])("refuses an invented reason in de/fr/it: %s", (body) => {
    expect(inventedFacts(body, src()).some((f) => f.startsWith("reason:"))).toBe(true);
  });

  it("accepts a reason the person's own message states", () => {
    const own = ["Please ask them to hurry: I am moving abroad next month and I am closing my Swiss bank account."];
    const body = "Dear Sir or Madam,\n\nPlease refund the charge soon, because I am moving abroad next month and closing my bank account.\n\nKind regards";
    expect(inventedFacts(body, src(own)).filter((f) => f.startsWith("reason:"))).toEqual([]);
  });

  it("accepts a letter with no reason clause at all", () => {
    expect(inventedFacts("Dear Sir or Madam,\n\nPlease explain the second charge.\n\nKind regards", src())).toEqual([]);
  });
});
