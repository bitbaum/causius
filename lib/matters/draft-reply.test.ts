import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { MASTER, testDb } from "../test/db";
import type { Db } from "../db";
import { answerProblems, DRAFT_ASK, questionsAsked } from "./answer-check";
import { DRAFT_REPLY_LABEL, withDraftReply } from "./draft-reply";
import { createMatter, loadMatter, openMatter, readDocument } from "./store";
import { runTurn } from "./agent";

describe("the Draft reply button", () => {
  it("is first, once, and in the reader's language, in all four locales", () => {
    for (const locale of ["en", "de", "fr", "it"] as const) {
      const r = withDraftReply(["I want a refund", DRAFT_REPLY_LABEL[locale].toUpperCase(), "Let me explain more"], { locale, offer: true });
      expect(r[0]).toBe(DRAFT_REPLY_LABEL[locale]);
      expect(r.filter((x) => x.toLowerCase() === DRAFT_REPLY_LABEL[locale].toLowerCase())).toHaveLength(1);
      expect(r).toHaveLength(3);
    }
    expect(Object.values(DRAFT_REPLY_LABEL)).toEqual(["Draft reply", "Antwort entwerfen", "Rédiger une réponse", "Preparare una risposta"]);
  });

  it("is left out once there is a draft", () => {
    expect(withDraftReply(["a", "b"], { locale: "en", offer: false })).toEqual(["a", "b"]);
  });

  it("each label is itself a request for a draft", () => {
    for (const l of Object.values(DRAFT_REPLY_LABEL)) expect(DRAFT_ASK.test(l), l).toBe(true);
  });
});

describe("what counts as asking for a draft", () => {
  it.each([
    "Please draft a reply letter to Muster Telecom AG.",
    "Would you write an email to the landlord?",
    "Bitte verfasse einen Brief an die Verwaltung.",
    "Rédige une lettre à l'entreprise.",
    "Prepara una risposta alla lettera.",
  ])("%s", (m) => expect(DRAFT_ASK.test(m)).toBe(true));
  it.each(["What does this letter mean?", "Is the deadline binding?", "Ich bin in der Schweiz."])("not: %s", (m) => expect(DRAFT_ASK.test(m)).toBe(false));
});

describe("answer checks for a draft request", () => {
  const base = { toolNames: ["draft_document"], sources: 0 };
  it("asks for the draft when none was written", () => {
    expect(answerProblems("Before I draft, I need: 1 Why? 2 What do you want?", { ...base, draftAsked: true, drafted: false })).toContain("undrafted");
    expect(answerProblems("Done.", { ...base, draftAsked: true, drafted: true })).not.toContain("undrafted");
    expect(answerProblems("Hello.", { ...base, draftAsked: false, drafted: false })).not.toContain("undrafted");
  });
  it("allows one question after a draft, not two; the suggested replies do not count", () => {
    expect(questionsAsked("Drafted. Is your name right?\n\n```quick_replies\n[\"Yes?\", \"No?\"]\n```")).toBe(1);
    expect(answerProblems("Drafted. What is your name? And your address?", { ...base, draftAsked: true, drafted: true })).toContain("questions");
    expect(answerProblems("Drafted. What is your name?", { ...base, draftAsked: true, drafted: true })).not.toContain("questions");
  });
});

let db: Db;
let close: () => Promise<void>;
beforeAll(async () => ({ db, close } = await testDb()));
afterAll(() => close());

const LETTER =
  "Dear Muster Telecom AG,\n\nI am writing about your invoice of 20 November 2026 for CHF 49.90, which I have disputed. I would be grateful if you could look at it again. My name is [your name] and my address is [your address].\n\nThank you, and I am happy to discuss this in a short call.\n\nKind regards\n[your name]";

describe("a draft request in a matter", () => {
  it("stores a draft with placeholders and asks at most one question; no Draft reply button after it", async () => {
    const id = await createMatter(db, MASTER, {
      ownerSub: "o",
      jurisdiction: null,
      core: { title: "Invoice", summary: "A.\nB.", area: "telecom", facts: [], hide: [] },
    });
    let n = 0;
    const script = [
      { tools: [["draft_document", { title: "Reply to Muster Telecom", body: LETTER, to: "company" }]] },
      { text: "I drafted the reply from your letter. Fill in the [brackets]. Why did you dispute the invoice?" },
    ];
    const impl: typeof fetch = async () => {
      const r = script[Math.min(n++, script.length - 1)] as { text?: string; tools?: [string, unknown][] };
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
    const noSearch = async (query: string) => ({ status: "found", query, provider: "t", attempts: [], results: [] }) as never;
    const out = await runTurn({ db, master: MASTER, matterId: id, sub: "o", env: { GROQ_API_KEY: "k" }, fetchImpl: impl, today: "2026-12-17", locale: "en", text: "Muster Telecom AG wrote about its invoice of 20 November 2026 for CHF 49.90, which I have disputed. Please draft a reply letter to Muster Telecom AG.", search: noSearch });
    expect(out.ok).toBe(true);
    const v = (await loadMatter(db, MASTER, id, "o"))!;
    const drafts = v.documents.filter((d) => d.origin === "draft");
    expect(drafts).toHaveLength(1);
    const matter = (await openMatter(db, MASTER, id, "o"))!;
    const draft = await readDocument(db, matter, drafts[0]!.id);
    expect(draft?.text).toContain("[your name]");
    expect(draft?.text).toContain("[your address]");
    expect(draft?.text).toContain("Thank you, and I am happy to discuss this in a short call.");
    const last = v.events.filter((e) => e.kind === "message" && e.role === "assistant").at(-1)!;
    const text = last.kind === "message" ? last.text : "";
    expect(questionsAsked(text)).toBeLessThanOrEqual(1);
    expect(last.kind === "message" ? last.replies ?? [] : []).not.toContain("Draft reply");
  });
});

function model(script: { text?: string; tools?: [string, unknown][] }[]) {
  let n = 0;
  const impl: typeof fetch = async () => {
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
  return impl;
}
const noSearch = async (query: string) => ({ status: "found", query, provider: "t", attempts: [], results: [] }) as never;
const fresh = () =>
  createMatter(db, MASTER, { ownerSub: "o", jurisdiction: null, core: { title: "Invoice", summary: "A.\nB.", area: "telecom", facts: [], hide: [] } });
const go = (id: string, text: string, impl: typeof fetch, locale: "en" | "de" | "fr" | "it" = "en") =>
  runTurn({ db, master: MASTER, matterId: id, sub: "o", env: { GROQ_API_KEY: "k" }, fetchImpl: impl, today: "2026-12-17", locale, text, search: noSearch });
const lastMsg = async (id: string) => {
  const e = (await loadMatter(db, MASTER, id, "o"))!.events.filter((e) => e.kind === "message" && e.role === "assistant").at(-1)!;
  return e.kind === "message" ? e : (undefined as never);
};

describe("round 5 item 1, end to end", () => {
  it("a model that asks questions instead of drafting is corrected into a draft", async () => {
    const id = await fresh();
    const impl = model([
      { text: "Before I draft the reply, I need: 1 Why did you dispute it? 2 What do you want? 3 Your name? 4 Your address?" },
      { tools: [["draft_document", { title: "Reply to Muster Telecom", body: LETTER, to: "company" }]] },
      { text: "I drafted the reply with [brackets] for what I do not know. What is your name?" },
    ]);
    await go(id, "Muster Telecom AG wrote about its invoice of 20 November 2026 for CHF 49.90, which I have disputed. Please draft a reply letter.", impl);
    expect((await loadMatter(db, MASTER, id, "o"))!.documents.filter((d) => d.origin === "draft")).toHaveLength(1);
    expect(questionsAsked((await lastMsg(id)).text)).toBeLessThanOrEqual(1);
  });

  it.each([
    ["en", "Draft reply", "An invoice from a company. Here is what it means and what to do next."],
    ["de", "Antwort entwerfen", "Eine Rechnung einer Firma. Das bedeutet sie und das ist der nächste Schritt."],
    ["fr", "Rédiger une réponse", "Une facture d'une entreprise. Voici ce qu'elle signifie et la prochaine étape."],
    ["it", "Preparare una risposta", "Una fattura di un'azienda. Ecco che cosa significa e il prossimo passo."],
  ] as const)("after an analysis in %s the first suggested reply is the draft button", async (locale, label, answer) => {
    const id = await fresh();
    const long = "Muster Telecom AG schrieb zur Rechnung vom 20. November 2026 über CHF 49.90. ".repeat(6);
    const impl = model([{ text: `${answer}\n\n\`\`\`quick_replies\n["I want a refund", "Let me explain more"]\n\`\`\`` }]);
    await go(id, long, impl, locale);
    expect((await lastMsg(id)).replies?.[0]).toBe(label);
  });
});
