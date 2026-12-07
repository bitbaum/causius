import { describe, expect, it } from "vitest";
import { amountRoleProblems, amountRoleRewrite, amountsLineProblem, closingProblem, needsCallOffer } from "./tone";

/** Dogfood round 4: fresh synthetic letters only. */

describe("an explicit offer of a call (item 2a)", () => {
  it("refuses 'contact me by phone or email' as the only offer (live, 7 Dec)", () => {
    const live = "Dear Sir or Madam,\n\nPlease explain the charge.\n\nThank you. Please feel free to contact me by phone or email if clarification would help.\n\nKind regards";
    expect(closingProblem(live)).toMatch(/offer of a call/);
  });
  it.each([
    "Dear Sir or Madam,\n\nPlease explain the charge.\n\nThank you, and I would be happy to discuss this in a short call.\n\nKind regards",
    "Dear Sir or Madam,\n\nPlease explain the charge.\n\nThank you; feel free to call me.\n\nKind regards",
    "Sehr geehrte Damen und Herren\n\nBitte erklären Sie die Belastung.\n\nVielen Dank; gerne bespreche ich das in einem kurzen Telefonat.\n\nFreundliche Grüsse",
    "Madame, Monsieur,\n\nMerci d'expliquer le montant. Je reste disponible pour un échange téléphonique.\n\nCordialement",
    "Gentile servizio clienti,\n\nVi ringrazio. Possiamo sentirci al telefono se utile.\n\nCordiali saluti",
  ])("accepts an explicit call offer: %s", (body) => {
    expect(closingProblem(body)).toBeNull();
  });
  it.each([
    "Sehr geehrte Damen und Herren\n\nBitte erklären Sie die Belastung.\n\nVielen Dank. Sie erreichen mich per Telefon oder E-Mail.\n\nFreundliche Grüsse",
    "Madame, Monsieur,\n\nMerci d'expliquer le montant. Vous pouvez me joindre par téléphone ou par courriel.\n\nCordialement",
    "Gentile servizio clienti,\n\nVi ringrazio. Potete contattarmi per telefono o e-mail.\n\nCordiali saluti",
  ])("refuses contact details offered instead of a call: %s", (body) => {
    expect(closingProblem(body)).not.toBeNull();
  });
});

describe("a call offer in every letter except to an authority (item 13)", () => {
  const landlord = "Sehr geehrter Herr Keller\n\nIch bitte Sie, die Reparatur der Heizung in meiner Wohnung zu veranlassen.\n\nVielen Dank für Ihre Hilfe.\n\nFreundliche Grüsse";
  it("holds a landlord, a property manager or a private person to the call offer", () => {
    expect(needsCallOffer("person", landlord)).toBe(true);
    expect(needsCallOffer("company", landlord)).toBe(true);
    expect(needsCallOffer(undefined, "Madame, Monsieur,\n\nMerci à la régie de réparer le chauffage.\n\nCordialement")).toBe(true);
    // "office" in the address of a property manager is not an authority unless the letter is to one.
    expect(needsCallOffer("person", "Dear Property Management Office,\n\nPlease repair the heating.\n\nThank you.\n\nKind regards")).toBe(true);
  });
  it("does not ask it of a letter to an authority, or of a text that is no letter", () => {
    const authority = "Sehr geehrte Damen und Herren\n\nHiermit reiche ich ein Schlichtungsgesuch bei der Schlichtungsbehörde für Mietsachen ein.\n\nFreundliche Grüsse";
    expect(needsCallOffer("authority", authority)).toBe(false);
    expect(needsCallOffer("authority", "Contract between A and B. Clause 1.")).toBe(false);
  });
});

describe("the summary states only roles the person stated (item 11)", () => {
  const B = ["Muster Telecom AG, invoice of 20 November 2026: CHF 49.90 for a router rental. I never rented a router and I dispute this invoice."];
  const G = ["Google collected USD 343.53 on 1 December 2026. I asked them for a refund of USD 640.17."];
  it("refuses 'Refund requested' when the person only disputes the invoice", () => {
    expect(amountRoleProblems("Router invoice disputed.\nRefund requested: CHF 49.90", B)).not.toEqual([]);
    expect(amountRoleProblems("Die Rückerstattung von CHF 49.90 wird verlangt.", B)).not.toEqual([]);
    expect(amountRoleRewrite()).toMatch(/Disputed/);
  });
  it("accepts the disputed role, and keeps 'requested' where the person asked for a refund", () => {
    expect(amountRoleProblems("Router invoice disputed.\nDisputed: CHF 49.90 (invoice of 20 Nov 2026)", B)).toEqual([]);
    expect(amountRoleProblems("Bestritten: CHF 49.90 (Rechnung vom 20. Nov. 2026)", B)).toEqual([]);
    expect(amountRoleProblems("Refund requested: USD 640.17\nCollected 1 Dec 2026: USD 343.53", G)).toEqual([]);
  });
});

describe("one labelled amounts line in the summary (item 4)", () => {
  const own = ["I asked Example Cloud for a refund of USD 640.17. They collected USD 343.53 on 1 December 2026."];
  it("refuses a summary without it when the person's texts hold two amounts", () => {
    expect(amountsLineProblem("Billed twice.\nA refund is wanted.\nNext: wait for the reply.", own)).toMatch(/Amounts: requested USD 640\.17 · collected USD 343\.53 \(1 Dec 2026\)/);
  });
  it("accepts it, in four languages, up to 4 lines and 480 characters", () => {
    expect(amountsLineProblem("Billed twice.\nA refund is wanted.\nAmounts: requested USD 640.17 · collected USD 343.53 (1 Dec 2026)\nNext: wait for the reply.", own)).toBeNull();
    expect(amountsLineProblem("Doppelt belastet.\nBeträge: verlangt USD 640.17 · abgebucht USD 343.53 (1. Dez. 2026)", own)).toBeNull();
    expect(amountsLineProblem("Montants : demandé USD 640.17 · prélevé USD 343.53", own)).toBeNull();
    expect(amountsLineProblem("Importi: richiesto USD 640.17 · addebitato USD 343.53", own)).toBeNull();
    expect(amountsLineProblem("A.\nB.\nC.\nD.\nAmounts: requested USD 640.17 · collected USD 343.53", own)).toMatch(/at most 4 lines/);
  });
  it("refuses an amount in the line that the person never gave", () => {
    expect(amountsLineProblem("Amounts: requested USD 700.00 · collected USD 343.53", own)).toMatch(/not in the person's texts/);
  });
  it("asks for no line with one amount", () => {
    expect(amountsLineProblem("Billed once.\nNext: wait.", ["I paid CHF 49.90."])).toBeNull();
  });
});
