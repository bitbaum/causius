import { describe, expect, it } from "vitest";
import { fillSender, todayInLetterHead } from "./letter-head";

/** Dogfood round 4, item 3. Fresh synthetic letters. */
const TODAY = "2026-12-07";

describe("todayInLetterHead (item 3a)", () => {
  it("dates the letter head today, never the deadline (live, 7 Dec)", () => {
    const body = "Andrew Example\nBahnhofstrasse 1\n8001 Zürich\n\nZürich, 11. Dezember 2026\n\nSehr geehrte Damen und Herren\n\nBitte antworten Sie bis 11. Dezember 2026.\n\nFreundliche Grüsse";
    const out = todayInLetterHead(body, TODAY);
    expect(out).toContain("Zürich, 7. Dezember 2026\n");
    // The deadline in the body stays.
    expect(out).toContain("Bitte antworten Sie bis 11. Dezember 2026.");
  });
  it.each([
    ["11 December 2026\n\nDear Sir or Madam,\n\nText.\n\nKind regards", "7 December 2026\n"],
    ["Lausanne, le 11 décembre 2026\n\nMadame, Monsieur,\n\nTexte.\n\nCordialement", "Lausanne, le 7 décembre 2026\n"],
    ["Lugano, 11 dicembre 2026\n\nGentili Signore e Signori,\n\nTesto.\n\nCordiali saluti", "Lugano, 7 dicembre 2026\n"],
    ["Date: 2026-12-11\n\nDear Sir or Madam,\n\nText.\n\nKind regards", "Date: 2026-12-07\n"],
    ["Bern, 11.12.2026\n\nSehr geehrte Damen und Herren\n\nText.\n\nFreundliche Grüsse", "Bern, 07.12.2026\n"],
  ])("in the letter's language and format: %s", (body, head) => {
    expect(todayInLetterHead(body, TODAY)).toContain(head);
  });
  it("leaves a subject line and the body alone", () => {
    const body = "Invoice of 20 November 2026\n\nDear Sir or Madam,\n\nYour letter of 20 November 2026.\n\nKind regards";
    expect(todayInLetterHead(body, TODAY)).toBe(body);
  });
});

describe("fillSender (item 3b)", () => {
  const body = "Dear Sir or Madam,\n\nPlease explain the charge.\n\nThank you; I am happy to discuss this in a short call.\n\nKind regards\n[Your Name]\n[Your Address]";
  it("signs with the account name and drops the address lines", () => {
    expect(fillSender(body, "Andrew Example")).toBe("Dear Sir or Madam,\n\nPlease explain the charge.\n\nThank you; I am happy to discuss this in a short call.\n\nKind regards\nAndrew Example");
  });
  it("with no name known, ends with the bare closing", () => {
    expect(fillSender(body, undefined)).toBe("Dear Sir or Madam,\n\nPlease explain the charge.\n\nThank you; I am happy to discuss this in a short call.\n\nKind regards");
    expect(fillSender("[Ihr Name]\n[Ihre Adresse]\n\nSehr geehrte Damen und Herren\n\nText.\n\nFreundliche Grüsse\n[Ihr Name]", undefined)).toBe("Sehr geehrte Damen und Herren\n\nText.\n\nFreundliche Grüsse");
    expect(fillSender("Cordialement,\n[Votre nom]", "Anne")).toBe("Cordialement,\nAnne");
    expect(fillSender("Cordiali saluti\n[Il suo nome]\n[Il suo indirizzo]\n[YOUR-NAME]", undefined)).toBe("Cordiali saluti");
  });
  it("keeps redaction tokens, which are restored later", () => {
    const tokens = "Kind regards\n[NAME-1]\n[ADDRESS-1]";
    expect(fillSender(tokens, "Andrew Example")).toBe(tokens);
  });
});
