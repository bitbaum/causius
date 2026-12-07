import { describe, expect, it } from "vitest";
import { closingProblem } from "./tone";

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
