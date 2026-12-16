import { describe, expect, it } from "vitest";
import { addressedNames, salutationProblem } from "./salutation";

/** Dogfood round 4, item 10: a reply never opens with the user's own name. Fresh synthetic letters. */
const INCOMING = "Muster Telecom AG\nKundendienst\n\nDear Mr Andrew Martin,\n\nYour invoice of 20 November 2026 is CHF 49.90.\n\nKind regards\nMuster Telecom";
const own = [INCOMING];

describe("salutationProblem", () => {
  it("refuses the live reply addressed to the user (7 Dec)", () => {
    const reply = "Dear Mr Andrew Martin,\n\nI dispute the invoice.\n\nThank you; happy to discuss in a short call.\n\nKind regards";
    expect(salutationProblem(reply, { owner: [], own })).toMatch(/Dear Sir or Madam/);
    // The account name alone is enough.
    expect(salutationProblem("Dear Andrew,\n\nHello.\n\nKind regards", { owner: ["Andrew Martin"], own: [] })).not.toBeNull();
    // A name on the matter's hide list too.
    expect(salutationProblem("Dear Ms Weber,\n\nHello.\n\nKind regards", { owner: ["Claudia Weber"], own: [] })).not.toBeNull();
  });

  it.each([
    "Dear Muster Telecom AG customer service,\n\nI dispute the invoice.\n\nKind regards",
    "Dear Sir or Madam,\n\nI dispute the invoice.\n\nKind regards",
  ])("accepts a salutation to the recipient: %s", (reply) => {
    expect(salutationProblem(reply, { owner: ["Andrew Martin"], own })).toBeNull();
  });

  it("checks German, French and Italian salutations", () => {
    const de = ["Sehr geehrter Herr Martin\n\nIhre Rechnung.\n\nFreundliche Grüsse"];
    expect(salutationProblem("Sehr geehrter Herr Martin\n\nIch bestreite die Rechnung.\n\nFreundliche Grüsse", { owner: [], own: de })).toMatch(/Sehr geehrte Damen und Herren/);
    expect(salutationProblem("Sehr geehrte Damen und Herren\n\nIch bestreite die Rechnung.\n\nFreundliche Grüsse", { owner: [], own: de })).toBeNull();
    expect(salutationProblem("Monsieur Martin,\n\nJe conteste la facture.\n\nCordialement", { owner: ["Andrew Martin"], own: [] })).toMatch(/Madame, Monsieur/);
    expect(salutationProblem("Madame, Monsieur,\n\nJe conteste la facture.\n\nCordialement", { owner: ["Andrew Martin"], own: [] })).toBeNull();
    expect(salutationProblem("Gentile Signor Martin,\n\nContesto la fattura.\n\nCordiali saluti", { owner: ["Andrew Martin"], own: [] })).toMatch(/Gentili Signore e Signori/);
    expect(salutationProblem("Egregio Signor Martin,\n\nContesto la fattura.\n\nCordiali saluti", { owner: ["Andrew Martin"], own: [] })).not.toBeNull();
  });

  it("finds the name an incoming letter addresses", () => {
    expect(addressedNames([INCOMING])).toContain("Andrew Martin");
    expect(addressedNames(["Sehr geehrte Frau Weber\n\nText"])).toContain("Weber");
    expect(addressedNames(["Dear Sir or Madam,\n\nText"])).toEqual([]);
  });
});
