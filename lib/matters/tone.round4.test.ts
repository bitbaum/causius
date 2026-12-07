import { describe, expect, it } from "vitest";
import { closingProblem, needsCallOffer } from "./tone";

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
