import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Db } from "../db";
import { MASTER, testDb } from "../test/db";
import { runTurn } from "./agent";
import { withDocumentNames } from "./doc-names";
import { inventedClaims, withoutClaims } from "./draft-facts";
import { citedLaw, leadWithLaw, withLegalBasis } from "./legal-basis";
import { withoutLetters } from "./letters";
import { localPlaceholders } from "./sender";
import { appendMessage, createMatter, loadMatter, openMatter, readDocument } from "./store";

/** QA of 31 Dec 2026 on drafting (C-bb3bb42-1 to -5). Every letter here is invented. */
const INCOMING =
  "Muster Telecom AG\n\nDear Mr Martin,\n\nWe refer to our invoice of 20 November 2026 for CHF 49.90, which you have disputed. Kindly contact us regarding this invoice.\n\nKind regards\nMuster Telecom AG";
const LETTER =
  "Dear Muster Telecom AG,\n\nI refer to your invoice of 20 November 2026 for CHF 49.90, which I have disputed. Please explain the charge and the services it covers.\n\nThank you for your help. I am happy to discuss this by phone.\n\nKind regards\n[your name]\n[your address]";
const BRIEF =
  "Sehr geehrte Damen und Herren der Muster Telecom AG,\n\nich beziehe mich auf Ihre Rechnung vom 20. November 2026 über CHF 49.90, die ich bestritten habe. Bitte erläutern Sie mir die Positionen und die Leistungen, die der Rechnung zugrunde liegen.\n\nVielen Dank für Ihre Unterstützung. Gerne bespreche ich das telefonisch.\n\nMit freundlichen Grüssen\n[Your name]\n[Your address]";
const OR102 = { id: "1", title: "Art. 102 OR (SR 220)", url: "https://www.fedlex.admin.ch/eli/cc/27/317_321_377/de#art_102" };
const OTHER_LETTER =
  "Dear Mr Martin,\n\nWe refer to our invoice of 20 November 2026 for CHF 49.90 and explain why we believe it is correct.\n\nWe propose a resolution within 30 days of our reply.\n\nWhile I am unable to locate the specific provision governing invoice disputes in Swiss law (Art. 102 OR (SR 220)), parties perform their obligations in good faith.\n\nKind regards\n[Your name]";
const ID = "edff969a-c3d9-4c62-80ed-6569785009a5";

describe("law first (1)", () => {
  const law = [{ ...OR102, stated: "", latest: true }];
  const base = { jurisdiction: "CH", law: [], sources: [] };
  it("opens the letter with the provision the chat cited, with its status", () => {
    const named = { verified: [], unverified: ["Art. 102 OR (SR 220)"] };
    expect(withLegalBasis(LETTER, { ...base, lang: "en", chat: named })).toContain(
      "Dear Muster Telecom AG,\n\n[Legal basis: Art. 102 OR (SR 220), not verified. Check it before sending.]\n\nI refer to",
    );
    expect(withLegalBasis(LETTER, { ...base, lang: "en", law, chat: { verified: [OR102], unverified: ["Art. 1 OR"] } })).toContain("AG,\n\nLegal basis: Art. 102 OR (SR 220).\n\nI refer to");
  });
  it("moves a provision named only further down to the opening", () => {
    const body = LETTER.replace("Thank you for", "Under Art. 102 OR default needs a reminder. Thank you for");
    expect(withLegalBasis(body, { ...base, lang: "en", law })).toContain("AG,\n\nLegal basis: Art. 102 OR (SR 220).\n\nI refer");
  });
  it("labels a letter as unverified once, whatever the model wrote, and not at all with a verified citation", () => {
    const twice = BRIEF.replace(
      "ich beziehe",
      "[Rechtsgrundlage: nicht überprüft. Bitte vor dem Versand prüfen.]\n\n[Rechtsgrundlage: Unverifizierte Rechtsgrundlage. Es wird kein konkretes Gesetz genannt.]\n\nich beziehe",
    );
    const once = withLegalBasis(twice, { ...base, lang: "de" });
    expect(once.match(/Rechtsgrundlage/g)).toHaveLength(1);
    expect(withLegalBasis(once, { ...base, lang: "de" })).toBe(once);
    const verified = withLegalBasis(twice, { ...base, lang: "de", law, chat: { verified: [OR102], unverified: [] } });
    expect(verified).toContain("AG,\n\nRechtsgrundlage: Art. 102 OR (SR 220).\n\nich beziehe");
    expect(verified).not.toMatch(/nicht überprüft|Unverifiziert/);
  });
  it("a rewrite keeps the unverified provision of the letter it rewrites, in its own language", () => {
    const en = withLegalBasis(LETTER, { ...base, lang: "en", chat: { verified: [], unverified: ["Art. 102 OR (SR 220)"] } });
    expect(withLegalBasis(BRIEF, { ...base, lang: "de", drafts: [en] })).toContain("[Rechtsgrundlage: Art. 102 OR (SR 220), nicht überprüft. Bitte vor dem Versand prüfen.]");
  });
  it("knows the act by its French name, and splits read law from the rest", () => {
    expect(citedLaw("Selon l'art. 102 CO et l'Art. 97 CO, …".replace("l'art", "l'Art"), [OR102])).toEqual({ verified: [OR102], unverified: ["Art. 97 CO"] });
  });
  it("the answer leads with it", () => {
    const answer = "Your letter is ready.\n\nSend it soon.\n\nUnder Art. 102 OR default needs a reminder [1].";
    expect(leadWithLaw(answer, { lang: "en", read: [OR102] })).toBe(`Legal basis: Art. 102 OR (SR 220) [1].\n\n${answer}`);
    expect(leadWithLaw(answer, { lang: "de", read: [] })).toMatch(/^Rechtsgrundlage: Art\. 102 OR, nicht überprüft\.\n\n/);
    const first = "Under Art. 102 OR default needs a reminder [1].\n\nSend it soon.";
    expect(leadWithLaw(first, { lang: "en", read: [OR102] })).toBe(first);
    expect(leadWithLaw("Which invoice is it?", { lang: "en", read: [OR102] })).toBe("Which invoice is it?");
  });
});

describe("only what the person said (2)", () => {
  it.each([
    "I have retained the original invoice for my records.",
    "Die Originalrechnung liegt mir zur weiteren Klärung vor.",
    "Ich habe den Betrag bereits bezahlt.",
    "J'ai déjà résilié le contrat.",
    "Ho già pagato la fattura.",
    "I never ordered this service.",
  ])("refuses %j", (s) => {
    expect(inventedClaims(s, [INCOMING])).toEqual([s]);
    expect(withoutClaims(`Dear Sir or Madam,\n\nI refer to your invoice. ${s} Please explain it.`, [INCOMING])).toBe("Dear Sir or Madam,\n\nI refer to your invoice. Please explain it.");
  });
  it.each([
    ["I have already paid the invoice.", "I paid it in November."],
    ["I have paid the invoice.", "Ich habe die Rechnung bezahlt."],
    ["I have kept the original invoice.", "I still have the invoice."],
    ["Ich bitte Sie zu prüfen, ob die Rechnung storniert werden kann.", ""],
    ["I have received your invoice, which I have disputed.", ""],
    ["Please confirm whether the contract was cancelled.", ""],
  ])("keeps %j", (s, said) => expect(inventedClaims(s, [INCOMING, said])).toEqual([]));

  it("writes the placeholders in the letter's language", () => {
    expect(localPlaceholders("[Your name]\n[your address]\n[Date]", "de")).toBe("[Ihr Name]\n[Ihre Adresse]\n[Datum]");
    expect(localPlaceholders("[Your full name]\n[Ihre Kundennummer]", "fr")).toBe("[Votre nom]\n[Votre numéro de client]");
    expect(localPlaceholders("[Your phone number]\n[email address]", "it")).toBe("[Il suo numero di telefono]\n[La sua e-mail]");
    const kept = "[NAME-1] [1] [Name of the contact] [Fedlex](https://x.example)";
    expect(localPlaceholders(kept, "de")).toBe(kept);
  });
});

describe("no internal ids (3)", () => {
  const docs = [{ id: ID, name: "Reply to Muster" }];
  it.each([
    [`Draft letter – “Reply to Muster” (id ${ID.replaceAll("-", "\u2011")}).`, "Draft letter – “Reply to Muster”."],
    [`“Reply to Muster” (id\u202f${ID}) is ready.`, "“Reply to Muster” is ready."],
    ["The letter (id edff969a…) is ready.", "The letter is ready."],
    [`Saved (id ${ID}, for tool calls only).`, "Saved (“Reply to Muster”)."],
  ])("%j", (text, shown) => expect(withDocumentNames(text, docs)).toBe(shown));
  it("keeps numbers that are the person's", () => {
    const text = "Your customer number (12345678) and the invoice (id 20261120) are named.";
    expect(withDocumentNames(text, docs)).toBe(text);
  });
});

describe("one letter (4)", () => {
  it("takes a letter out of the answer, with its subject line, and leaves the rest", () => {
    const answer = `Here it is.\n\n**Subject:** Invoice\n\n${OTHER_LETTER}\n\nSend it by post.`;
    const out = withoutLetters(answer, "[see Documents]", [INCOMING]);
    expect(out.text).toBe("Here it is.\n\n[see Documents]\n\nSend it by post.");
    expect(out.found).toContain("Dear Mr Martin,");
  });
  it("also one without a closing, up to the next part", () => {
    expect(withoutLetters("Here it is.\n\nDear Mr Martin,\n\nWe refer to our invoice.\n\n**Next steps**\n\nSend it.", "[see Documents]").text).toBe("Here it is.\n\n[see Documents]\n\n**Next steps**\n\nSend it.");
  });
  it("leaves a quotation of the person's own letter, and a greeting", () => {
    for (const answer of [`They wrote:\n\n${INCOMING}\n\nThat is a request.`, "Hello Anna,\n\nthe invoice is not due yet."])
      expect(withoutLetters(answer, "[see Documents]", [INCOMING])).toEqual({ text: answer });
  });
});

let db: Db;
let close: () => Promise<void>;
beforeAll(async () => ({ db, close } = await testDb()));
afterAll(() => close());

type Reply = { text?: string; tools?: [string, unknown][] };
const model = (script: Reply[]): typeof fetch => {
  let n = 0;
  return async () => {
    const r = script[Math.min(n++, script.length - 1)]!;
    const tool_calls = r.tools?.map(([name, args], i) => ({ id: `c${n}_${i}`, type: "function", function: { name, arguments: JSON.stringify(args) } }));
    return Response.json({ choices: [{ message: { role: "assistant", content: r.text ?? "", tool_calls }, finish_reason: r.tools ? "tool_calls" : "stop" }] });
  };
};
const search = async (query: string) => ({ status: "found", query, provider: "t", attempts: [], results: [] }) as never;
const matter = () => createMatter(db, MASTER, { ownerSub: "o", jurisdiction: null, core: { title: "Invoice", summary: "A.\nB.", area: "telecom", facts: [], hide: [] } });
async function say(id: string, text: string, script: Reply[]) {
  await runTurn({ db, master: MASTER, matterId: id, sub: "o", env: { GROQ_API_KEY: "k" }, fetchImpl: model(script), today: "2026-12-31", locale: "en", text, search });
  const v = (await loadMatter(db, MASTER, id, "o"))!;
  const m = (await openMatter(db, MASTER, id, "o"))!;
  const last = v.events.filter((e) => e.kind === "message" && e.role === "assistant").at(-1)!;
  const drafts = await Promise.all(v.documents.filter((d) => d.origin === "draft").map(async (d) => ({ language: d.language, name: d.name, id: d.id, text: (await readDocument(db, m, d.id))!.text })));
  return { chat: last.kind === "message" ? last : null!, drafts };
}
const draft = (title: string, body: string): Reply => ({ tools: [["draft_document", { title, body, to: "company" }]] });
/** The first body paragraph of a letter. */
const opening = (text: string) => text.split("\n\n")[1]!;

describe("the QA walk, end to end", () => {
  it("draft and rewrite open with the law the chat cites; the chat shows no second letter, id or raw reply", async () => {
    const id = await matter();
    const live = `**Draft letter – “Reply to Muster Telecom AG” (id ${ID.replaceAll("-", "\u2011")})**\n\n${OTHER_LETTER}\n\n**Suggested quick replies**\n\n["Send the invoice details"]\n["Explain the charge"]\n"Call me back"`;
    const invented = LETTER.replace("Please explain", "I have retained the original invoice for my records. Please explain");
    const one = await say(id, INCOMING + "\n\nDraft reply", [draft("Reply to Muster Telecom AG", invented), draft("Reply to Muster Telecom AG", invented), { text: live }]);
    expect(one.drafts).toHaveLength(1);
    expect(opening(one.drafts[0]!.text)).toBe("[Legal basis: Art. 102 OR (SR 220), not verified. Check it before sending.]");
    expect(one.drafts[0]!.text).not.toMatch(/retained|30 days/);
    expect(one.drafts[0]!.text).toMatch(/Dear Muster Telecom AG,[\s\S]+\[Your name\]\n\[Your address\]$/);
    expect(one.chat.text).toMatch(/^Legal basis: Art\. 102 OR \(SR 220\), not verified\.\n/);
    expect(one.chat.text).toContain("The letter is under Documents: “Reply to Muster Telecom AG”.");
    expect(one.chat.text).not.toMatch(/Dear Mr Martin|our invoice|30 days|edff969a|\[\s*"|quick replies/i);
    expect(one.chat.replies).toEqual(["Send the invoice details", "Explain the charge", "Call me back"]);

    const two = await say(id, "Please rewrite the draft 'Reply to Muster Telecom AG' in German", [draft("Antwort an Muster Telecom AG", BRIEF), { text: "The German version is ready." }]);
    const de = two.drafts.find((d) => d.language === "de")!;
    expect(opening(de.text)).toBe("[Rechtsgrundlage: Art. 102 OR (SR 220), nicht überprüft. Bitte vor dem Versand prüfen.]");
    expect(de.text).toMatch(/\[Ihr Name\]\n\[Ihre Adresse\]$/);
    expect(de.text.match(/Rechtsgrundlage/g)).toHaveLength(1);
  });

  it("with verified law, draft and answer name it without the label", async () => {
    const id = await matter();
    const m = (await openMatter(db, MASTER, id, "o"))!;
    await appendMessage(db, m, { actor: "o", role: "user", text: INCOMING });
    await appendMessage(db, m, { actor: "agent", role: "assistant", text: "Under Art. 102 OR a debtor is in default only after a reminder [1].", sources: [OR102] });
    const { drafts, chat } = await say(id, "Draft reply", [draft("Reply", LETTER), draft("Reply", LETTER), { text: "The reply is ready." }]);
    expect(opening(drafts[0]!.text)).toBe("Legal basis: Art. 102 OR (SR 220). I assume that Swiss law applies.");
    expect(chat.text).toBe("Legal basis: Art. 102 OR (SR 220) [1].\n\nThe reply is ready.");
    expect(chat.sources).toEqual([OR102]);
  });

  it("a letter the model only wrote into the chat is saved, and the chat points to it", async () => {
    const id = await matter();
    const { drafts, chat } = await say(id, `${INCOMING}\n\nDraft reply`, [{ text: `Here is your letter.\n\n${LETTER}` }]);
    expect(drafts).toHaveLength(1);
    expect(drafts[0]!.text).toContain("Dear Muster Telecom AG,");
    expect(chat.text).not.toContain("Dear Muster");
    expect(chat.text).toContain(`“${drafts[0]!.name}”`);
  });

  it("a translation of the letter the person received stays in the chat", async () => {
    const id = await matter();
    const translated = `Hier ist die Übersetzung.\n\n${INCOMING.replace("Dear Mr Martin", "Sehr geehrter Herr Martin").replace("We refer to our invoice", "Wir beziehen uns auf unsere Rechnung").replace("Kindly contact us regarding this invoice", "Bitte melden Sie sich")}`;
    const { drafts, chat } = await say(id, `Please translate this into German:\n\n${INCOMING}`, [{ text: translated }]);
    expect(drafts).toEqual([]);
    expect(chat.text).toContain("Sehr geehrter Herr Martin");
  });
});
