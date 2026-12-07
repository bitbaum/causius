import { describe, expect, it } from "vitest";
import { inventedFacts, factsRefusal } from "./draft-facts";

const TODAY = "2026-12-06";
const check = (body: string, own: string[] = [], extra: Partial<Parameters<typeof inventedFacts>[1]> = {}) =>
  inventedFacts(body, { own, tools: [], recordedDates: [], today: TODAY, ...extra });

describe("invented facts in a draft", () => {
  it("refuses the amount the person never gave (the live case: 800 CHF)", () => {
    expect(check("Sie schulden Mietrückstände von 800 CHF.", ["Ich habe die Miete von Dezember noch nicht bezahlt."])).toEqual(["800 CHF"]);
  });

  it("accepts an amount the person gave, in another format", () => {
    expect(check("Mietrückstände von 800 CHF", ["Der Vermieter verlangt CHF 800.-"])).toEqual([]);
    expect(check("CHF 800.–", ["pay 800 CHF"])).toEqual([]);
    expect(check("USD 1,234.50", ["I paid 1’234.50 dollars"])).toEqual([]);
  });

  it("reads en, de, fr and it number formats", () => {
    expect(check("EUR 1.234,50", ["1234.50 euros"])).toEqual([]);
    expect(check("1 234,50 €", ["1'234.50"])).toEqual([]);
    expect(check("Fr. 1’234", ["1234 francs"])).toEqual([]);
    expect(check("€ 99,90", ["99.90"])).toEqual([]);
    expect(check("12,50 EUR", ["99.90"])).toEqual(["12,50 EUR"]);
    expect(check("remboursement de 250 CHF", ["je réclame 250 francs"])).toEqual([]);
    expect(check("rimborso di 250 CHF", [])).toEqual(["250 CHF"]);
  });

  it("accepts a placeholder", () => {
    expect(check("Mietrückstände von [Betrag] CHF und [CHF 800]", [])).toEqual([]);
  });

  it("refuses an invented reference number and accepts a given one", () => {
    expect(check("Ihre Referenz #123456 und Nr. AB-7788", ["Rechnung Nr. AB-7788"])).toEqual(["#123456"]);
    expect(check("Case number 4455667", ["my case 4455667"])).toEqual([]);
    expect(check("Case number 4455667", [])).toEqual(["4455667"]);
  });

  it("accepts a figure taken from a page read this turn", () => {
    expect(check("The fee is USD 25.00 per month", [], { tools: ["Pricing: USD 25.00 / month"] })).toEqual([]);
  });

  it("refuses a past date nobody gave, accepts own, recorded, today and future dates", () => {
    expect(check("Am 3. Dezember 2026 habe ich bezahlt.", ["Ich habe am 5. November 2026 bezahlt."])).toEqual(["2026-12-03"]);
    expect(check("Am 5. November 2026 habe ich bezahlt.", ["Ich habe am 5. November 2026 bezahlt."])).toEqual([]);
    expect(check("Am 3. Dezember 2026", [], { recordedDates: ["2026-12-03"] })).toEqual([]);
    expect(check("Heute, 6. Dezember 2026", [])).toEqual([]);
    expect(check("bis zum 20. Dezember 2026", [])).toEqual([]);
  });

  it("says what to do", () => {
    expect(factsRefusal(["800 CHF"])).toBe("not stored: 800 CHF is not in the person's documents or words; use a [placeholder] or ask");
    expect(factsRefusal(["800 CHF", "#123456"])).toContain("800 CHF, #123456 are not in");
  });
});
