import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Db } from "../db";
import { MASTER, testDb } from "../test/db";
import { runTurn } from "./agent";
import { addDocument, createMatter, listMatters, loadMatter, openMatter, setJurisdiction } from "./store";

let db: Db;
let close: () => Promise<void>;
beforeAll(async () => ({ db, close } = await testDb()));
afterAll(() => close());

const OWNER = "actor-owner";
const ENV = { GROQ_API_KEY: "shared-key" };
const TODAY = "2026-12-06"; // a Sunday

function scriptedModel(replies: Array<{ text?: string; tools?: Array<[string, unknown]> }>) {
  const seen: string[] = [];
  let n = 0;
  const impl: typeof fetch = async (_url, init) => {
    seen.push(String(init?.body ?? ""));
    const r = replies[Math.min(n++, replies.length - 1)]!;
    return Response.json({
      choices: [
        {
          message: {
            role: "assistant",
            content: r.text ?? "",
            tool_calls: r.tools?.map(([name, args], i) => ({
              id: `call_${n}_${i}`,
              type: "function",
              function: { name, arguments: JSON.stringify(args) },
            })),
          },
          finish_reason: r.tools ? "tool_calls" : "stop",
        },
      ],
    });
  };
  return { impl, seen };
}

async function matter(jurisdiction?: string) {
  return createMatter(db, MASTER, {
    ownerSub: OWNER,
    jurisdiction: jurisdiction ?? null,
    core: { title: "New matter", summary: "", area: "", facts: [], hide: [] },
  });
}

/** A matter that already has its title and summary: the first-turn update_matter check (round 3, item 17) does not apply. */
const NAMED = { title: "A matter", summary: "What happened.\nWhat the person wants.\nThe next step." };
const namedMatter = () => createMatter(db, MASTER, { ownerSub: OWNER, core: { ...NAMED, area: "", facts: [], hide: [] } });

const run = (id: string, text: string, model: ReturnType<typeof scriptedModel>, extra: Record<string, unknown> = {}) =>
  runTurn({ db, master: MASTER, matterId: id, sub: OWNER, env: ENV, fetchImpl: model.impl, today: TODAY, locale: "en", text, ...extra });
const view = async (id: string) => (await loadMatter(db, MASTER, id, OWNER))!;
const lastResult = (model: ReturnType<typeof scriptedModel>, round: number) => {
  const body = JSON.parse(model.seen[round]!) as { messages: Array<{ role: string; content: string }> };
  return body.messages.at(-1)!.content;
};

describe("weekdays", () => {
  it("gives the model today's weekday and a calendar, and corrects a weekday it still gets wrong", async () => {
    const id = await matter();
    const model = scriptedModel([
      { tools: [["record_deadline", { date: "2026-12-11", label: "Reply to the bank" }]] },
      { text: "Please reply by Mon 11 Dec; Tue 12 Dec is a spare day." },
    ]);
    await run(id, "The bank wants an answer by 11 December.", model);
    const first = JSON.parse(model.seen[0]!) as { messages: Array<{ content: string }> };
    expect(first.messages[0]!.content).toContain("Today: Sunday 2026-12-06");
    expect(first.messages[0]!.content).toContain("2026-12-11 Friday");
    // The tool result echoes the true weekday.
    expect(lastResult(model, 1)).toContain("recorded: Fri 2026-12-11");
    const last = (await view(id)).events.filter((e) => e.kind === "message").at(-1)!;
    expect(last).toMatchObject({ text: "Please reply by Fri 11 Dec; Sat 12 Dec is a spare day." });
  });

  it("corrects the weekday in a letter and in an approval summary", async () => {
    const id = await matter();
    const model = scriptedModel([
      {
        tools: [
          ["draft_document", { title: "Letter", body: "Please answer by Monday, 11 December 2026." }],
          ["request_approval", { action: "send", summary: "Send it on Tue 8 Dec" }],
          ["add_task", { label: "Call on Mon 7 Dec" }],
        ],
      },
      { text: "Done." },
    ]);
    await run(id, "Write to the bank.", model);
    const v = await view(id);
    const m = (await openMatter(db, MASTER, id, OWNER))!;
    void m;
    expect(v.approvals[0]!.summary).toBe("Send it on Tue 8 Dec");
    expect(v.items[0]!.label).toBe("Call on Mon 7 Dec");
    const doc = v.documents[0]!;
    const { readDocument } = await import("./store");
    const text = (await readDocument(db, { ...(m as object), sees: "full" } as never, doc.id))!.text;
    expect(text).toBe("Please answer by Friday, 11 December 2026.");
  });
});

describe("real deadlines and plan dates", () => {
  it("refuses a date that has already gone by, and says a mentioned date is a note", async () => {
    const id = await matter();
    const model = scriptedModel([
      { tools: [["record_deadline", { date: "2026-12-03", label: "Pay the invoice" }]] },
      { text: "Noted." },
    ]);
    await run(id, "The invoice was due on 3 December.", model);
    expect(lastResult(model, 1)).toMatch(/refused: 2026-12-03 is already past[\s\S]*note_fact[\s\S]*passed/);
    expect((await view(id)).items).toEqual([]);
  });

  it("stores a real deadline that has gone by as passed, and the list never shows it as next due", async () => {
    const id = await matter();
    const model = scriptedModel([
      { tools: [["record_deadline", { date: "2026-12-03", label: "Objection period ended", passed: true }]] },
      { text: "It has passed." },
    ]);
    await run(id, "The notice said I had until 3 December.", model);
    const v = await view(id);
    expect(v.items).toMatchObject([{ kind: "deadline", due: "2026-12-03", passed: true, status: "open" }]);
    expect(lastResult(model, 1)).toContain("recorded as passed: Thu 2026-12-03 (3 days ago)");
    // A task sits earlier than the open deadline, and a passed deadline is earlier still.
    const m = (await openMatter(db, MASTER, id, OWNER))!;
    const { addItem } = await import("./store");
    await addItem(db, m, { kind: "task", due: "2026-12-07", label: "Gather papers" });
    await addItem(db, m, { kind: "deadline", due: "2026-12-20", label: "Appeal" });
    const mine = (await listMatters(db, MASTER, OWNER, TODAY)).find((x) => x.id === id)!;
    expect(mine.nextDue).toEqual({ date: "2026-12-20", label: "Appeal" });
  });

  it("falls back to the latest passed deadline when nothing is open, and ignores tasks", async () => {
    const id = await matter();
    const m = (await openMatter(db, MASTER, id, OWNER))!;
    const { addItem } = await import("./store");
    await addItem(db, m, { kind: "task", due: "2026-12-07", label: "Gather papers" });
    expect((await listMatters(db, MASTER, OWNER, TODAY)).find((x) => x.id === id)!.nextDue).toBeNull();
    await addItem(db, m, { kind: "deadline", due: "2026-12-01", label: "Early", passed: true });
    await addItem(db, m, { kind: "deadline", due: "2026-12-03", label: "Late", passed: true });
    expect((await listMatters(db, MASTER, OWNER, TODAY)).find((x) => x.id === id)!.nextDue).toEqual({
      date: "2026-12-03",
      label: "Late",
      passed: true,
    });
  });

  it("does not call a quote 'from your letter' when it is not in the person's documents", async () => {
    const id = await matter();
    const model = scriptedModel([
      { tools: [["record_deadline", { date: "2026-12-18", label: "Reply", quote: "You must reply within 14 days of this letter" }]] },
      { text: "Recorded." },
    ]);
    await run(id, "I got a letter from the landlord.", model);
    expect(lastResult(model, 1)).toContain("not in the person's documents");
    expect((await view(id)).items).toMatchObject([{ due: "2026-12-18", source: "user", quote: undefined }]);
  });

  it("keeps a quote that is in the person's own letter, as the letter's", async () => {
    const id = await matter();
    const m = (await openMatter(db, MASTER, id, OWNER))!;
    await addDocument(db, m, { name: "notice.txt", mime: "text/plain", origin: "upload", text: "Bitte antworten Sie bis zum 18. Dezember 2026 schriftlich.", bySub: OWNER });
    const model = scriptedModel([
      { tools: [["record_deadline", { date: "2026-12-18", label: "Reply", quote: "antworten Sie bis zum 18. Dezember 2026 schriftlich" }]] },
      { text: "Recorded." },
    ]);
    await run(id, "See the notice.", model);
    expect((await view(id)).items).toMatchObject([{ due: "2026-12-18", source: "letter", quote: "antworten Sie bis zum 18. Dezember 2026 schriftlich" }]);
  });

  it("refuses a date that differs from the date its own quote states", async () => {
    const id = await matter();
    const m = (await openMatter(db, MASTER, id, OWNER))!;
    await addDocument(db, m, { name: "notice.txt", mime: "text/plain", origin: "upload", text: "Frist: 11. Dezember 2026.", bySub: OWNER });
    const model = scriptedModel([
      { tools: [["record_deadline", { date: "2026-12-14", label: "Reply", quote: "Frist: 11. Dezember 2026" }]] },
      { text: "Noted." },
    ]);
    await run(id, "See the notice.", model);
    expect(lastResult(model, 1)).toContain("the quote says 2026-12-11");
    expect((await view(id)).items).toEqual([]);
  });

  it("asks for a deadline when a date the person states has only a plan task", async () => {
    const id = await namedMatter();
    const model = scriptedModel([
      { tools: [["add_task", { label: "Send the reply", date: "2026-12-08" }]] },
      { text: "I planned the reply for 8 December." },
      { tools: [["web_search", { query: "bank reply deadline" }], ["read_law", { act: "OR", article: "1" }], ["record_deadline", { date: "2026-12-11", label: "Reply to the bank", quote: "reply by 11 December" }]] },
      { text: "Recorded; your deadline is 11 December [1]." },
    ]);
    const rounds: string[][] = [];
    await run(id, "The bank says: please reply by 11 December.", model, { readLaw: (async () => ({ cite: "OR (SR 220)", collection: "Fedlex", result: { ok: true as const, article: { heading: "Art. 1", text: "Zum Abschlusse eines Vertrages…", url: "https://www.fedlex.admin.ch/eli/cc/27/317_321_377/de#art_1", inForceSince: "2026-01-01" } } })) as never, onRound: (r: { problems: string[] }) => rounds.push(r.problems), search: async (query: string) => ({ status: "found", query, provider: "t", attempts: [], results: [{ title: "Source", url: "https://example.org/s", snippet: "s" }] }) as never, });
    expect(rounds).toEqual([[], ["unrecorded"], [], []]);
    expect(lastResult(model, 2)).toContain("A stated date 2026-12-11 is not recorded as a deadline");
    const v = await view(id);
    expect(v.items.filter((i) => i.kind === "deadline")).toMatchObject([{ due: "2026-12-11" }]);
  });

  it("does not ask for a deadline that is already recorded, or a date that has passed", async () => {
    const id = await namedMatter();
    const m = (await openMatter(db, MASTER, id, OWNER))!;
    const { addItem } = await import("./store");
    await addItem(db, m, { kind: "deadline", due: "2026-12-11", label: "Reply" });
    const model = scriptedModel([{ text: "Your reply is due 11 December." }]);
    const rounds: string[][] = [];
    await run(id, "Reply by 11 December. The old Frist 3 December is over.", model, { onRound: (r: { problems: string[] }) => rounds.push(r.problems) });
    // Never "unrecorded" for either; the past date in the new message is asked about once (round 3, item 7).
    expect(rounds).toEqual([["past_unrecorded"], []]);
  });

  it("warns when a step is dated after the deadline it serves", async () => {
    const id = await matter();
    const m = (await openMatter(db, MASTER, id, OWNER))!;
    const { addItem } = await import("./store");
    await addItem(db, m, { kind: "deadline", due: "2026-12-11", label: "Reply" });
    const model = scriptedModel([
      { tools: [["add_task", { label: "Send the reply", date: "2026-12-14", basis: "3 days after the deadline of 2026-12-11" }]] },
      { text: "Added." },
    ]);
    await run(id, "Plan it.", model);
    expect(lastResult(model, 1)).toMatch(/Warning: this step is dated after the deadline Fri 2026-12-11/);
  });

  it("lists deadlines and planned steps apart, with passed ones flagged", async () => {
    const id = await matter();
    const m = (await openMatter(db, MASTER, id, OWNER))!;
    const { addItem } = await import("./store");
    await addItem(db, m, { kind: "deadline", due: "2026-12-01", label: "Old duty" });
    await addItem(db, m, { kind: "task", due: "2026-12-08", label: "Gather papers" });
    const model = scriptedModel([{ text: "Hello." }]);
    await run(id, "Where do we stand?", model);
    const system = (JSON.parse(model.seen[0]!) as { messages: Array<{ content: string }> }).messages[0]!.content;
    expect(system).toContain("Deadlines (a duty with a date):\n- Tue 2026-12-01: Old duty [PASSED 5 days ago]");
    expect(system).toContain("Planned steps (target dates, NOT deadlines):\n- Tue 2026-12-08: Gather papers");
  });

  it("records the same deadline, fact and draft once", async () => {
    const id = await matter();
    const call: Array<[string, unknown]> = [
      ["record_deadline", { date: "2026-12-11", label: "Reply" }],
      ["note_fact", { fact: "The bank wrote on 1 December." }],
      ["draft_document", { title: "Letter", body: "Dear bank" }],
    ];
    for (let i = 0; i < 2; i++) await run(id, "Go.", scriptedModel([{ tools: call }, { text: "Done." }]));
    const v = await view(id);
    expect(v.items).toHaveLength(1);
    expect(v.core.facts).toEqual(["The bank wrote on 1 December."]);
    expect(v.documents).toHaveLength(1);
  });
});

describe("jurisdiction", () => {
  it("is never changed by the model once the person picked it", async () => {
    const id = await matter("CH-ZH");
    const model = scriptedModel([
      { tools: [["update_matter", { title: "Rent", jurisdiction: "LI", basis: "I live in Liechtenstein" }]] },
      { text: "Done." },
    ]);
    await run(id, "I live in Liechtenstein but I rent in Zürich.", model);
    expect(lastResult(model, 1)).toContain("already CH-ZH");
    expect((await view(id)).jurisdiction).toBe("CH-ZH");
  });

  it("refuses a code with no basis, and a country Causius does not work in", async () => {
    const id = await matter();
    const model = scriptedModel([
      { tools: [["update_matter", { title: "Dispute", jurisdiction: "LI" }]] },
      { tools: [["update_matter", { jurisdiction: "US", basis: "I live in the US" }]] },
      { text: "Which country's law applies?" },
    ]);
    await run(id, "I live in the US and have a dispute.", model);
    expect(lastResult(model, 1)).toMatch(/Jurisdiction refused: basis must be[\s\S]*ask the person which country/);
    expect(lastResult(model, 2)).toMatch(/Jurisdiction refused: US is not a place Causius works in/);
    expect((await view(id)).jurisdiction).toBeNull();
  });

  it("refuses US for a matter that says Zürich in the person's own words", async () => {
    const id = await matter();
    const model = scriptedModel([
      { tools: [["update_matter", { title: "Terms", jurisdiction: "US", basis: "I live in Zürich" }]] },
      { text: "Which law?" },
    ]);
    await run(id, "I live in Zürich and Google closed my account.", model);
    expect(lastResult(model, 1)).toContain("Jurisdiction refused");
    expect((await view(id)).jurisdiction).toBeNull();
  });

  it("is set from the person's own words, and marked as set by Causius", async () => {
    const id = await matter();
    const model = scriptedModel([
      { tools: [["update_matter", { title: "Rent", jurisdiction: "CH-ZH", basis: "I live in Zürich" }]] },
      { text: "Done." },
    ]);
    await run(id, "I live in Zürich and my landlord raised the rent.", model);
    const v = await view(id);
    expect(v.jurisdiction).toBe("CH-ZH");
    expect(v.core.jurisdictionBy).toBe("model");
  });

  it("is the owner's to change: the owner's word replaces the model's and is marked theirs", async () => {
    const id = await matter("CH-ZH");
    const m = (await openMatter(db, MASTER, id, OWNER))!;
    expect(await setJurisdiction(db, m, "CH-BE", "model")).toBe(false);
    expect(await setJurisdiction(db, m, "CH-BE", "owner")).toBe(true);
    const v = await view(id);
    expect(v.jurisdiction).toBe("CH-BE");
    expect(v.core.jurisdictionBy).toBe("owner");
    expect(await setJurisdiction(db, m, null, "owner")).toBe(true);
    expect((await view(id)).jurisdiction).toBeNull();
  });

  it("tells the model to ask when none is set", async () => {
    const id = await matter();
    const model = scriptedModel([{ text: "Hello." }]);
    await run(id, "Hi", model);
    const system = (JSON.parse(model.seen[0]!) as { messages: Array<{ content: string }> }).messages[0]!.content;
    expect(system).toContain("Jurisdiction: not set: ask the person which country's law applies, never guess a foreign country");
  });
});

describe("tone", () => {
  it("does not store a threatening letter, and tells the model to rewrite it", async () => {
    const id = await matter();
    const model = scriptedModel([
      { tools: [["draft_document", { title: "Letter", body: "If you do not reply this will be escalated to the Bank of Lithuania as a sanctions breach." }]] },
      { tools: [["draft_document", { title: "Letter", body: "Please reply by 18 December. Thank you for your help; I am happy to talk by phone." }]] },
      { text: "I drafted a polite letter." },
    ]);
    await run(id, "Write to my bank.", model);
    expect(lastResult(model, 1)).toMatch(/^Result of draft_document: not stored: the text contains/);
    expect((await view(id)).documents).toHaveLength(1);
    const m = (await openMatter(db, MASTER, id, OWNER))!;
    const { readDocument } = await import("./store");
    expect((await readDocument(db, { ...m, sees: "full" }, (await view(id)).documents[0]!.id))!.text).toContain("Thank you for your help");
  });

  it("refuses the live hint in a company letter, and accepts it to a named authority", async () => {
    const id = await matter();
    const hint = "Please explain the charge. I will consider whether further action - such as consumer-protection avenues - is warranted.";
    const model = scriptedModel([
      { tools: [["draft_document", { title: "Letter", to: "company", body: hint }], ["draft_document", { title: "Complaint", to: "authority", body: `To the Banking Ombudsman's office\n\n${hint}` }]] },
      { text: "Done." },
    ]);
    await run(id, "Write to my bank.", model);
    const body = JSON.parse(model.seen[1]!) as { messages: Array<{ content: string }> };
    const result = body.messages.at(-1)!.content;
    expect(result).toContain("not stored: the text contains");
    expect(result).toContain("as a separate next step, not in the letter");
    expect((await view(id)).documents.map((d) => d.name)).toEqual(["Complaint"]);
  });

  it("does not store a threatening approval summary", async () => {
    const id = await matter();
    const model = scriptedModel([
      { tools: [["request_approval", { action: "send", summary: "Send the letter; we will report you to the authorities" }]] },
      { text: "Done." },
    ]);
    await run(id, "Send it.", model);
    expect(lastResult(model, 1)).toContain("not stored");
    expect((await view(id)).approvals).toEqual([]);
  });
});

describe("next due and passed dates", () => {
  it("treats a legacy deadline recorded as open but now in the past as passed, never the headline", async () => {
    const id = await matter();
    const m = (await openMatter(db, MASTER, id, OWNER))!;
    const { addItem } = await import("./store");
    // Recorded as open by an old release: no passed flag, date already gone.
    await addItem(db, m, { kind: "deadline", due: "2026-12-03", label: "Legacy" });
    await addItem(db, m, { kind: "deadline", due: "2026-12-20", label: "Appeal" });
    const find = async (today: string) => (await listMatters(db, MASTER, OWNER, today)).find((x) => x.id === id)!.nextDue;
    expect(await find("2026-12-06")).toEqual({ date: "2026-12-20", label: "Appeal" });
    // Only a passed one left: shown grey, flagged passed.
    expect(await find("2026-12-21")).toEqual({ date: "2026-12-20", label: "Appeal", passed: true });
    // A deadline that is today is still open.
    expect(await find("2026-12-20")).toEqual({ date: "2026-12-20", label: "Appeal" });
  });
});
