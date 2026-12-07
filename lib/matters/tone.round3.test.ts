import { describe, expect, it } from "vitest";
import { amountRoleProblems, amountRoleRewrite, closingProblem, letterShapeProblem, toneProblems } from "./tone";

/** The live sentence, 7 Dec (DCE-8 FAIL b). */
const LIVE =
  "If I do not hear back by that date, I will consider whether further action - such as contacting the Google Cloud billing-dispute team or relevant consumer-protection avenues - is warranted.";
const GOOGLE = `Google Cloud Billing Support\n\nDear Google Cloud Billing Support team,\n\nPlease refund the charge of 1 December.\n\n${LIVE}\n\nKind regards`;
const hinted = (text: string, to?: "company" | "authority" | "person", title?: string) =>
  toneProblems(text, { to, title }).some((p) => p.kind === "hint");

describe("hints apply to every letter except one to a named authority (item 1a)", () => {
  it("refuses the live sentence to Google whatever `to` the model passes", () => {
    expect(hinted(GOOGLE, "company")).toBe(true);
    expect(hinted(GOOGLE, "person")).toBe(true);
    expect(hinted(GOOGLE, "authority")).toBe(true);
    expect(hinted(LIVE, "authority", "Letter to Google Cloud Billing Support")).toBe(true);
  });

  it("accepts a neutral next step in a letter to a named authority, in four languages", () => {
    expect(hinted("To the cantonal tax office\n\nIf I do not hear back, the next step would be a complaint to the regulator.", "authority")).toBe(false);
    expect(hinted("An das Steueramt Zürich\n\nFalls ich keine Antwort erhalte, wende ich mich an die Ombudsstelle.", "authority")).toBe(false);
    expect(hinted("Au Tribunal des baux\n\nJe me réserve le droit d'entreprendre d'autres démarches.", "authority")).toBe(false);
    expect(hinted("All'Ufficio delle imposte\n\nMi riservo di intraprendere ulteriori azioni.", "authority")).toBe(false);
  });

  it("treats a company name as a company even when `to` says authority", () => {
    expect(hinted("Muster Telecom AG\n\nI reserve my rights.", "authority")).toBe(true);
    expect(hinted("Beispiel GmbH, Kundendienst\n\nIch behalte mir weitere Schritte vor.", "authority")).toBe(true);
  });
});

describe("new hints (item 1e, item 14)", () => {
  it.each([
    "I may escalate this.",
    "I will contact your billing dispute team.",
    "Please forward this to the dispute resolution department.",
    "I will decide whether further steps are needed.",
    "Ich werde die Sache eskalieren müssen.",
    "Ich werde ein Streitschlichtungsverfahren einleiten.",
    "Ich werde weitere Massnahmen prüfen.",
    "Sinon je devrai escalader.",
    "Je contacterai votre service des litiges.",
    "J'envisagerai d'autres mesures.",
    "Dovrò fare una escalation.",
    "Scriverò al vostro ufficio contestazioni.",
    "Valuterò ulteriori azioni.",
  ])("refuses for a company: %s", (sentence) => {
    expect(hinted(sentence, "company")).toBe(true);
  });

  it("refuses withholding payment and a provisional objection in a company letter (item 14)", () => {
    expect(toneProblems("Accordingly, I am withholding payment until the above items are provided.", { to: "company" }).length).toBeGreaterThan(0);
    expect(toneProblems("Please treat this as a provisional objection.", { to: "company" }).length).toBeGreaterThan(0);
    expect(toneProblems("Ich halte die Zahlung zurück, bis die Belege vorliegen.", { to: "company" }).length).toBeGreaterThan(0);
    expect(toneProblems("Je suspends le paiement jusqu'à réception.", { to: "company" }).length).toBeGreaterThan(0);
    expect(toneProblems("Sospendo il pagamento fino alla ricezione.", { to: "company" }).length).toBeGreaterThan(0);
    expect(toneProblems("Ich erhebe Rechtsvorschlag.", { to: "company" }).length).toBeGreaterThan(0);
  });

  it("leaves withholding to the person who says they withhold, and Rechtsvorschlag to a Zahlungsbefehl", () => {
    expect(toneProblems("I am withholding payment until the items are provided.", { to: "company", own: ["I am withholding payment until they explain it."] })).toEqual([]);
    expect(toneProblems("Ich erhebe Rechtsvorschlag.", { to: "company", own: ["Zahlungsbefehl Nr. 123 des Betreibungsamts"] })).toEqual([]);
  });
});

describe("closing (item 1f)", () => {
  it("refuses a company letter closed without thanks and an offer of a call", () => {
    expect(closingProblem("Dear Sir,\n\nPlease refund the charge.\n\nI look forward to your prompt update.\n\nKind regards")).toMatch(/close with thanks and an offer of a call/);
  });
  it.each([
    "Dear Sir,\n\nPlease refund the charge.\n\nThank you for your help. I am happy to discuss this by phone.\n\nKind regards",
    "Sehr geehrte Damen und Herren\n\nBitte erstatten Sie den Betrag.\n\nVielen Dank. Für ein Gespräch bin ich gerne telefonisch erreichbar.\n\nFreundliche Grüsse",
    "Madame, Monsieur,\n\nMerci de rembourser le montant. Je reste à disposition pour un appel.\n\nCordialement",
    "Gentile servizio clienti,\n\nVi ringrazio. Sono disponibile per una chiamata.\n\nCordiali saluti",
  ])("accepts thanks and a call offer: %s", (body) => {
    expect(closingProblem(body)).toBeNull();
  });
  it.each([
    "Sehr geehrte Damen und Herren\n\nBitte erstatten Sie den Betrag bis 18. Dezember.\n\nFreundliche Grüsse",
    "Madame, Monsieur,\n\nVeuillez rembourser le montant.\n\nCordialement",
    "Gentile servizio clienti,\n\nVi chiedo il rimborso.\n\nCordiali saluti",
  ])("refuses a closing without them: %s", (body) => {
    expect(closingProblem(body)).not.toBeNull();
  });
});

describe("one letter per draft (item 14)", () => {
  const one = "Dear Sir,\n\nPlease explain invoice 123.\n\nThank you; happy to discuss by phone.\n\nKind regards";
  it("refuses two letters in one body, and a how-to guide around a letter", () => {
    expect(letterShapeProblem(`${one}\n\n---\n\n${one}`)).toMatch(/one letter per draft_document/);
    expect(letterShapeProblem(`## How to send it\n\n1. Print it.\n2. Sign it.\n\n${one}`)).toMatch(/one letter per draft_document/);
  });
  it("accepts one letter with its addressee block", () => {
    expect(letterShapeProblem(`Muster Telecom AG\nKundendienst\n8000 Zürich\n\nRe: Invoice 123\n\n${one}`)).toBeNull();
  });
});

describe("amount roles in the summary (item 5)", () => {
  it("refuses the live summary: one amount nested in another", () => {
    const live = "Google Cloud billed twice.\nUSD 640.17 refund (incl. USD 343.53 collected 1 Dec)\nNext: wait for the reply.";
    expect(amountRoleProblems(live).length).toBeGreaterThan(0);
    expect(amountRoleRewrite()).toContain("one amount per role, each labelled");
  });
  it("accepts one labelled amount per line", () => {
    expect(amountRoleProblems("Refund requested: USD 640.17\nCollected 1 Dec: USD 343.53")).toEqual([]);
    expect(amountRoleProblems("Rückerstattung verlangt: CHF 640.17\nAm 1. Dezember abgebucht: CHF 343.53")).toEqual([]);
    expect(amountRoleProblems("Remboursement demandé : CHF 640.17\nPrélevé le 1er décembre : CHF 343.53")).toEqual([]);
    expect(amountRoleProblems("Rimborso richiesto: CHF 640.17\nAddebitato il 1° dicembre: CHF 343.53")).toEqual([]);
  });
  it("refuses an amount with no role, and nesting, in de/fr/it", () => {
    expect(amountRoleProblems("Streit um CHF 49.90.").length).toBeGreaterThan(0);
    expect(amountRoleProblems("Verlangt: CHF 640.17, davon CHF 343.53 abgebucht").length).toBeGreaterThan(0);
    expect(amountRoleProblems("Demandé : CHF 640.17 dont CHF 343.53 prélevés").length).toBeGreaterThan(0);
    expect(amountRoleProblems("Richiesto: CHF 640.17 di cui CHF 343.53 addebitati").length).toBeGreaterThan(0);
  });
  it("keeps the owed-word check: a requested refund is never outstanding", () => {
    expect(amountRoleProblems("Refund requested: the outstanding USD 640.17").length).toBeGreaterThan(0);
  });
});
