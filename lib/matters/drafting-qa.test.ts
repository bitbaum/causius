import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Db } from "../db";
import { MASTER, testDb } from "../test/db";
import { runTurn } from "./agent";
import { withDocumentNames } from "./doc-names";
import { draftLanguage, rewriteTarget } from "./draft-language";
import { verifiedLaw, withLegalBasis, withoutContradiction } from "./legal-basis";
import { PLACEHOLDERS, truePlaceholders, withSender } from "./sender";
import { addDocument, appendMessage, createMatter, loadMatter, openMatter, readDocument } from "./store";

/** QA of 25 Dec 2026 on drafting (D1 to D4). Every letter here is invented. */
const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-/i;
const INCOMING =
  "Muster Telecom AG\n\nDear Mr Martin,\n\nWe refer to our invoice of 20 November 2026 for CHF 49.90, which you have disputed. Please tell us why.\n\nKind regards\nPeter Keller\nMuster Telecom AG";
const LETTER_EN =
  "Dear Muster Telecom AG,\n\nThank you for your message. I have received your invoice dated 20 November 2026 for CHF 49.90, which I have disputed. Could you please explain the charge and the services it covers?\n\nThank you for your help. I am happy to discuss this by phone.\n\nKind regards,\nMartin";
const LETTER_DE =
  "Sehr geehrte Damen und Herren der Muster Telecom AG,\n\nvielen Dank für Ihre Nachricht. Ich habe Ihre Rechnung vom 20. November 2026 über CHF 49.90 erhalten, die ich bereits angefochten habe. Bitte erläutern Sie mir die Positionen und die Unterlagen, die der Rechnung zugrunde liegen, damit ich sie nachvollziehen kann.\n\nVielen Dank für Ihre Unterstützung. Gerne bespreche ich das telefonisch.\n\nMit freundlichen Grüßen,\nMartin";
const OR102 = { id: "1", title: "Art. 102 OR (SR 220)", url: "https://www.fedlex.admin.ch/eli/cc/27/317_321_377/de#art_102" };
const CHAT = "Under Art. 102 OR a debtor is in default only after the creditor has sent a reminder [1].";

const given = (messages: string[] = [INCOMING], more: { ownerName?: string; hide?: string[] } = {}) => ({ hide: [], messages, ...more });

describe("the signature (D2)", () => {
  it("never takes the name the incoming letter greets, in all four languages", () => {
    const closings = { en: "Kind regards,", de: "Mit freundlichen Grüssen", fr: "Cordialement,", it: "Cordiali saluti" };
    for (const lang of ["en", "de", "fr", "it"] as const) {
      const out = withSender(`Dear Sir or Madam,\n\nText.\n\n${closings[lang]}\nMartin`, given(), lang);
      expect(out).not.toContain("Martin");
      expect(out.split("\n").slice(-2)).toEqual([PLACEHOLDERS[lang].name, PLACEHOLDERS[lang].address]);
    }
  });
  it("also on the closing line, with a title, spelled with ß, or missing", () => {
    for (const end of ["Kind regards, Martin", "Mit freundlichen Grüßen\nMartin", "Kind regards,\n\n**Andrew Martin**", "Kind regards"]) {
      const out = withSender(`Dear Sir or Madam,\n\nText.\n\n${end}`, given(), "en");
      expect(out, end).not.toContain("Martin");
      expect(out, end).toMatch(/\[Your name\]\n\[Your address\]$/);
    }
  });
  it("does not take the name of the other side's writer, or one in the body", () => {
    expect(withSender("Dear Sir or Madam,\n\nMy name is Martin. Text.\n\nKind regards\nPeter Keller", given(), "en")).toBe(
      "Dear Sir or Madam,\n\nMy name is [Your name]. Text.\n\nKind regards\n[Your name]\n[Your address]",
    );
  });
  it("keeps a name the person gave: typed, introduced beside the letter, hidden, or on the account", () => {
    const signed = (name: string) => `Dear Sir or Madam,\n\nText.\n\nKind regards\n${name}`;
    expect(withSender(signed("Anna Weber"), given([INCOMING, "Anna Weber"]), "en")).toContain("\nAnna Weber\n");
    expect(withSender(signed("Andrew Martin"), given([`My name is Andrew Martin.\n\n${INCOMING}`]), "en")).toContain("\nAndrew Martin\n");
    expect(withSender(signed("Anna Weber"), given([INCOMING], { hide: ["Anna Weber"] }), "en")).toContain("\nAnna Weber\n");
    expect(withSender(signed("Anna Weber"), given([INCOMING], { ownerName: "Anna Weber" }), "en")).toContain("\nAnna Weber\n");
  });
  it("replaces an address the person did not type, keeps one they did, and leaves an enclosure line", () => {
    const body = "Dear Sir or Madam,\n\nText.\n\nKind regards\n[Your name]\nBahnhofstrasse 1\n8001 Zürich\n\nEnclosures";
    expect(withSender(body, given(), "en")).toBe("Dear Sir or Madam,\n\nText.\n\nKind regards\n[Your name]\n[Your address]\n\nEnclosures");
    expect(withSender(body, given(["I live at Bahnhofstrasse 1\n8001 Zürich"]), "en")).toBe(body);
  });
  it("leaves a redaction token, and a text that is no letter", () => {
    expect(withSender("Dear Sir or Madam,\n\nText.\n\nKind regards\n[NAME-1]", given(), "en")).toContain("\n[NAME-1]\n");
    expect(withSender("Contract\n\n1. Parties", given(), "en")).toBe("Contract\n\n1. Parties");
  });
});

describe("what the answer says about placeholders (D2)", () => {
  const draft = "Dear Sir or Madam,\n\nText.\n\nKind regards\n[Your name]\n[Your address]";
  const o = { lang: "en", answerLang: "en" } as const;
  it("a true claim is left alone", () => {
    const answer = "I drafted the letter, with placeholders for your name and address. Send it soon.";
    expect(truePlaceholders(answer, draft, o)).toEqual({ answer, draft });
  });
  it("one the draft lacks is added to it", () => {
    const out = truePlaceholders("It has placeholders for your name and customer number.", draft, o);
    expect(out.draft).toMatch(/\[Your address\]\n\[Your customer number\]$/);
  });
  it("a name already filled in is not called a placeholder", () => {
    const out = truePlaceholders("Drafted. It has placeholders for your name and address.", draft.replace("[Your name]", "Anna Weber"), o);
    expect(out.answer).toBe("Drafted. Still to fill in: [Your address].");
  });
  it("a claim about a draft with none is dropped", () => {
    expect(truePlaceholders("Drafted. I used placeholders.", "Contract text.", o).answer).toBe("Drafted.");
  });
});

describe("the legal basis of a letter (D1)", () => {
  const law = verifiedLaw([{ id: 1, at: "", kind: "message", actor: "agent", role: "assistant", text: CHAT, sources: [OR102] }]);
  const o = { law, sources: law, jurisdiction: null };
  it("carries what an answer cited, with what it said", () => {
    expect(law).toEqual([{ title: OR102.title, url: OR102.url, stated: "Under Art. 102 OR a debtor is in default only after the creditor has sent a reminder.", latest: true }]);
  });
  it("is stated right after the salutation, with the law assumed when none is set", () => {
    expect(withLegalBasis(LETTER_EN, { ...o, lang: "en" })).toContain(
      "Dear Muster Telecom AG,\n\nLegal basis: Art. 102 OR (SR 220). I assume that Swiss law applies.\n\nThank you for your message.",
    );
    expect(withLegalBasis(LETTER_DE, { ...o, lang: "de" })).toContain("Rechtsgrundlage: Art. 102 OR (SR 220). Ich gehe davon aus, dass schweizerisches Recht gilt.");
    expect(withLegalBasis(LETTER_EN, { ...o, lang: "en", jurisdiction: "CH-ZH" })).not.toContain("assume");
  });
  it("is labelled unverified when nothing was verified", () => {
    for (const [lang, word] of [["en", "unverified"], ["de", "nicht überprüft"], ["fr", "non vérifiée"], ["it", "non verificata"]] as const) {
      const out = withLegalBasis(LETTER_EN, { lang, law: [], sources: [], jurisdiction: null });
      expect(out).toContain(word);
      // Said once: a second pass adds nothing.
      expect(withLegalBasis(out, { lang, law: [], sources: [], jurisdiction: null })).toBe(out);
    }
  });
  it("leaves a letter that names its basis and assumption alone", () => {
    const body = LETTER_EN.replace("Thank you for your message.", "I assume Swiss law applies; under Art. 102 OR default needs a reminder.");
    expect(withLegalBasis(body, { ...o, lang: "en" })).toBe(body);
  });
  it("an answer cannot take a verified citation back; an honest gap about another rule stays", () => {
    const denial = "Here is the letter. I could not verify the specific Swiss Code of Obligations provision on default (Verzug) in this session. Send it soon.";
    expect(withoutContradiction(denial, { law, rewriting: true, lang: "en" })).toBe(
      "Here is the letter. The legal basis cited earlier in this matter stands: Art. 102 OR (SR 220) [1]. Send it soon.",
    );
    expect(withoutContradiction(denial, { law, rewriting: false, lang: "en" })).toBe(denial);
    expect(withoutContradiction("I could not verify Art. 102 OR.", { law, rewriting: false, lang: "de" })).toContain("gilt weiterhin");
    expect(withoutContradiction(denial, { law: [], rewriting: true, lang: "en" })).toBe(denial);
  });
});

describe("document names (D3)", () => {
  const id = "282e9eb8-94dc-4472-9aab-80047e409ccb";
  const other = "af9a8903-95e7-447f-8a4c-6b34d83d1d84";
  const docs = [{ id, name: "Reply to Muster" }];
  it.each([
    [`Use the draft you already have (document ${id}).`, "Use the draft you already have (“Reply to Muster”)."],
    [`It is saved as document ${id}.`, "It is saved as “Reply to Muster”."],
    [`“Reply to Muster” (document ID: \`${id}\`) is ready.`, "“Reply to Muster” is ready."],
    [`Gespeichert als Dokument ${id}.`, "Gespeichert als “Reply to Muster”."],
    [`Saved (id ${other}) for you.`, "Saved for you."],
    [`Open /api/matters/${other}/documents/${id} now.`, "Open “Reply to Muster” now."],
  ])("%s", (text, shown) => expect(withDocumentNames(text, docs)).toBe(shown));
  it("keeps a reference of the person's own", () => {
    expect(withDocumentNames(`Your case ${other} is open.`, docs, [`Case ${other}`])).toContain(other);
  });
});

describe("a draft's language (D4)", () => {
  it("is read from its text, and the button's target from its message", () => {
    expect(draftLanguage(LETTER_EN)).toBe("en");
    expect(draftLanguage(LETTER_DE)).toBe("de");
    expect(draftLanguage("Madame, Monsieur,\n\nMerci.")).toBe("fr");
    expect(draftLanguage("Contract")).toBeNull();
    expect(rewriteTarget("Please rewrite the draft 'It's mine' in German")).toBe("de");
    expect(rewriteTarget("Please rewrite it")).toBeNull();
  });
});

let db: Db;
let close: () => Promise<void>;
beforeAll(async () => ({ db, close } = await testDb()));
afterAll(() => close());

type Reply = { text?: string; tools?: [string, unknown][] };
function model(script: Reply[]) {
  const seen: string[] = [];
  let n = 0;
  const impl: typeof fetch = async (_url, init) => {
    seen.push(String(init?.body ?? ""));
    const r = script[Math.min(n++, script.length - 1)]!;
    return Response.json({
      choices: [
        {
          message: {
            role: "assistant",
            content: r.text ?? "",
            tool_calls: r.tools?.map(([name, args], i) => ({ id: `c${n}_${i}`, type: "function", function: { name, arguments: JSON.stringify(args) } })),
          },
          finish_reason: r.tools ? "tool_calls" : "stop",
        },
      ],
    });
  };
  return { impl, seen };
}
const search = async (query: string) => ({ status: "found", query, provider: "t", attempts: [], results: [] }) as never;

/** The QA matter: the letter pasted, answered with Art. 102 OR and its source, no jurisdiction set. */
async function qaMatter() {
  const id = await createMatter(db, MASTER, { ownerSub: "o", jurisdiction: null, core: { title: "Invoice", summary: "A.\nB.", area: "telecom", facts: [], hide: [] } });
  const m = (await openMatter(db, MASTER, id, "o"))!;
  await appendMessage(db, m, { actor: "o", role: "user", text: INCOMING });
  await appendMessage(db, m, { actor: "agent", role: "assistant", text: CHAT, sources: [OR102] });
  return { id, m };
}
const turn = (id: string, text: string, impl: typeof fetch) =>
  runTurn({ db, master: MASTER, matterId: id, sub: "o", env: { GROQ_API_KEY: "k" }, fetchImpl: impl, today: "2026-12-17", locale: "en", text, search });
async function after(id: string) {
  const v = (await loadMatter(db, MASTER, id, "o"))!;
  const last = v.events.filter((e) => e.kind === "message" && e.role === "assistant").at(-1)!;
  const m = (await openMatter(db, MASTER, id, "o"))!;
  const drafts = await Promise.all(v.documents.filter((d) => d.origin === "draft").map(async (d) => ({ ...d, text: (await readDocument(db, m, d.id))!.text })));
  return { v, last: last.kind === "message" ? last : null!, drafts };
}

describe("the QA matter, end to end", () => {
  it("a draft names the law the chat cited, assumes Swiss law, and is signed with a placeholder", async () => {
    const { id } = await qaMatter();
    const call: Reply = { tools: [["draft_document", { title: "Reply to Muster Telecom AG", body: LETTER_EN, to: "company" }]] };
    // The model leaves the basis out even when told once.
    const m = model([call, call, { text: "I drafted the reply with placeholders for your name and address." }]);
    await turn(id, "Draft reply", m.impl);
    const { drafts, last, v } = await after(id);
    expect(m.seen[0]).toContain("Law already verified in this matter");
    expect(m.seen[1]).toContain("the letter states no legal basis");
    expect(drafts).toHaveLength(1);
    expect(drafts[0]!.text).toContain("Legal basis: Art. 102 OR (SR 220). I assume that Swiss law applies.");
    expect(drafts[0]!.text).toMatch(/Kind regards,\n\[Your name\]\n\[Your address\]$/);
    // What passed before still holds: the company is addressed, the amount is exact, thanks and a call.
    expect(drafts[0]!.text).toContain("Dear Muster Telecom AG,");
    expect(drafts[0]!.text).toContain("CHF 49.90");
    expect(drafts[0]!.text).toContain("I am happy to discuss this by phone.");
    expect(drafts[0]!.language).toBe("en");
    expect(last.text).toContain("placeholders for your name and address");
    expect(v.events.some((e) => e.kind === "step" && e.tool === "unverified")).toBe(false);
  });

  it("a German rewrite keeps the basis and the placeholders, does not deny the citation, and shows no id", async () => {
    const { id, m: open } = await qaMatter();
    const first = (await addDocument(db, open, { name: "Reply to Muster", mime: "text/markdown", origin: "draft", to: "company", text: withSender(LETTER_EN, given(), "en"), bySub: "agent" }))!;
    const call: Reply = { tools: [["draft_document", { title: "Antwort an Muster", body: LETTER_DE, to: "company" }]] };
    const m = model([
      call,
      call,
      { text: `The German version of document ${first} is stored, with placeholders for your name and address. I could not verify the specific Swiss Code of Obligations provision on default (Verzug) in this session.` },
    ]);
    await turn(id, "Please rewrite the draft 'Reply to Muster' in German", m.impl);
    const { drafts, last } = await after(id);
    expect(drafts.map((d) => d.language).sort()).toEqual(["de", "en"]);
    const de = drafts.find((d) => d.language === "de")!;
    expect(de.text).toContain("Rechtsgrundlage: Art. 102 OR (SR 220). Ich gehe davon aus, dass schweizerisches Recht gilt.");
    expect(de.text).toMatch(/\[Ihr Name\]\n\[Ihre Adresse\]$/);
    expect(last.text).not.toMatch(/could not verify/);
    expect(last.text).toContain("Art. 102 OR (SR 220) [1]");
    expect(last.sources).toEqual([OR102]);
    expect(last.text).not.toMatch(UUID);
    expect(last.text).toContain("“Reply to Muster”");
  });

  it("without any verified law the draft carries the unverified label", async () => {
    const id = await createMatter(db, MASTER, { ownerSub: "o", jurisdiction: null, core: { title: "Invoice", summary: "A.\nB.", area: "telecom", facts: [], hide: [] } });
    const m = model([{ tools: [["draft_document", { title: "Reply", body: LETTER_EN, to: "company" }]] }, { text: "Drafted." }]);
    await turn(id, INCOMING, m.impl);
    expect((await after(id)).drafts[0]!.text).toContain("[Legal basis: unverified. The applicable law is not set");
  });

  it("an answer stored before the fix is shown without its id", async () => {
    const { id, m } = await qaMatter();
    const doc = (await addDocument(db, m, { name: "Reply to Muster", mime: "text/markdown", origin: "draft", text: LETTER_EN, bySub: "agent" }))!;
    await appendMessage(db, m, { actor: "agent", role: "assistant", text: `Use the draft you already have (document ${doc}).` });
    expect((await after(id)).last.text).toBe("Use the draft you already have (“Reply to Muster”).");
  });
});
