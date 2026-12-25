import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Db } from "../db";
import { MASTER, testDb } from "../test/db";
import { runTurn } from "./agent";
import { createMatter, loadMatter } from "./store";

/**
 * Dogfood round 4, agent-level: fresh synthetic matters, scripted models, no
 * real model and no network.
 */
let db: Db;
let close: () => Promise<void>;
beforeAll(async () => ({ db, close } = await testDb()));
afterAll(() => close());

const OWNER = "actor-owner";
const ENV = { GROQ_API_KEY: "shared-key" };
const TODAY = "2026-12-07";

type Reply = { text?: string; tools?: Array<[string, unknown]> };
function scriptedModel(replies: Reply[]) {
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
            tool_calls: r.tools?.map(([name, args], i) => ({ id: `c${n}_${i}`, type: "function", function: { name, arguments: JSON.stringify(args) } })),
          },
          finish_reason: r.tools ? "tool_calls" : "stop",
        },
      ],
    });
  };
  return { impl, seen };
}

const matter = (jurisdiction: string | null, core: { title?: string; summary?: string; area?: string; hide?: string[] } = {}) =>
  createMatter(db, MASTER, {
    ownerSub: OWNER,
    jurisdiction,
    core: { title: core.title ?? "Invoice question", summary: core.summary ?? "An invoice is disputed.\nA reply is planned.", area: core.area ?? "telecom", facts: [], hide: core.hide ?? [] },
  });
const view = async (id: string) => (await loadMatter(db, MASTER, id, OWNER))!;
const steps = async (id: string) => (await view(id)).events.flatMap((e) => (e.kind === "step" ? [e] : []));
const lastAnswer = async (id: string) => {
  const e = (await view(id)).events.filter((e) => e.kind === "message" && e.role === "assistant").at(-1)!;
  return e.kind === "message" ? e.text : "";
};
const noSearch = async (query: string) => ({ status: "found", query, provider: "t", attempts: [], results: [] }) as never;
const run = (id: string, text: string, model: { impl: typeof fetch }, extra: Record<string, unknown> = {}) =>
  runTurn({ db, master: MASTER, matterId: id, sub: OWNER, env: ENV, fetchImpl: model.impl, today: TODAY, locale: "en", text, search: noSearch, ...extra });

export { matter, view, steps, lastAnswer, run, scriptedModel, TODAY };

const LETTER = "Dear Sir or Madam,\n\nI received your invoice and do not understand the charge on it. Could you please explain it to me?\n\nThank you, and I am happy to discuss this in a short call.\n\nKind regards";

describe("item 12: a practical letter needs no citation and no label", () => {
  it("drafts a letter with nothing read: corrected once, then stored without the unverified label", async () => {
    const id = await matter(null);
    const model = scriptedModel([
      { tools: [["draft_document", { title: "Reply about the invoice", body: LETTER, to: "company" }]] },
      { text: "I drafted a short reply asking them to explain the invoice. Send it this week and keep a copy." },
      { text: "I drafted a short reply asking them to explain the invoice. Send it this week and keep a copy." },
    ]);
    await run(id, "Please write a short reply to Muster Telecom about the invoice.", model);
    expect((await steps(id)).map((s) => s.tool)).not.toContain("unverified");
  });

  it("labels an answer that states a right under the law with nothing read", async () => {
    const id = await matter(null);
    const claim = "Under Swiss law you are entitled to get back what was charged twice, and the company must refund it. Send the letter this week, keep a copy of it, and tell me what they answer so we can plan the next step together with you. Keep the invoice, the bank statement and every email in this matter, and write down when you called them and what they said.";
    const model = scriptedModel([{ text: claim }]);
    await run(id, "Can I get my money back?", model);
    expect((await steps(id)).map((s) => s.tool)).toContain("unverified");
  });
});

describe("item 13: the landlord letter needs a call offer", () => {
  const landlord = "Sehr geehrter Herr Keller\n\nIch bitte Sie, die Reparatur der Heizung in meiner Wohnung zu veranlassen.\n\nVielen Dank für Ihre Hilfe.\n\nFreundliche Grüsse";
  it.each(["person", "company"])("refuses it sent as to:%s", async (to) => {
    const id = await matter(null, { title: "Heating repair", area: "tenancy" });
    const model = scriptedModel([{ tools: [["draft_document", { title: "Letter to the landlord", body: landlord, to }]] }, { text: "Done." }]);
    await run(id, "Please write to my landlord about the heating.", model);
    expect(model.seen[1]).toContain("offer of a call");
    expect((await view(id)).documents.filter((d) => d.origin === "draft")).toHaveLength(0);
  });
  it("stores a letter to the conciliation authority without one", async () => {
    const id = await matter(null, { title: "Heating repair", area: "tenancy" });
    const body = "Sehr geehrte Damen und Herren\n\nHiermit reiche ich ein Schlichtungsgesuch bei der Schlichtungsbehörde für Mietsachen ein.\n\nFreundliche Grüsse";
    const model = scriptedModel([{ tools: [["draft_document", { title: "Schlichtungsgesuch", body, to: "authority" }]] }, { text: "Done." }]);
    await run(id, "Please write the request to the Schlichtungsbehörde.", model);
    expect((await view(id)).documents.filter((d) => d.origin === "draft")).toHaveLength(1);
  });
});

describe("item 10: the reply is not addressed to the user", () => {
  const incoming = "Muster Telecom AG\nKundendienst\n\nDear Mr Andrew Martin,\n\nYour invoice is enclosed.\n\nKind regards\nMuster Telecom";
  const reply = (salutation: string) => `${salutation}\n\nI do not agree with the invoice and ask you to explain it.\n\nThank you, and I am happy to discuss this in a short call.\n\nKind regards`;
  it("refuses 'Dear Mr Andrew Martin' and stores 'Dear Sir or Madam'", async () => {
    const id = await matter(null, { title: "Telecom invoice" });
    const model = scriptedModel([
      { tools: [["draft_document", { title: "Reply to Muster Telecom", body: reply("Dear Mr Andrew Martin,"), to: "company" }]] },
      { tools: [["draft_document", { title: "Reply to Muster Telecom", body: reply("Dear Sir or Madam,"), to: "company" }]] },
      { text: "Done." },
    ]);
    await run(id, `Please reply to this letter:\n\n${incoming}`, model, { ownerName: "Andrew Martin" });
    expect(model.seen[1]).toContain("Dear Sir or Madam");
    const drafts = (await view(id)).documents.filter((d) => d.origin === "draft");
    expect(drafts).toHaveLength(1);
  });
});

describe("item 9b: a task date needs a basis", () => {
  it("stores add_task with a date but no basis undated, and says so", async () => {
    const id = await matter(null);
    const model = scriptedModel([{ tools: [["add_task", { label: "Reply", date: "2026-12-14" }]] }, { text: "Added." }]);
    await run(id, "Plan the reply.", model);
    expect(model.seen[1]).toContain("without a date");
    expect((await view(id)).items.filter((i) => i.kind === "task")).toMatchObject([{ label: "Reply", due: null }]);
  });
  it("keeps the date with the person's own words or a rule relative to a recorded deadline", async () => {
    const id = await matter(null);
    const model = scriptedModel([
      { tools: [["record_deadline", { date: "2026-12-16", label: "Reply to the landlord" }]] },
      { tools: [["add_task", { label: "Send the reply", date: "2026-12-14", basis: "2 days before the deadline of 2026-12-16" }], ["add_task", { label: "Call the bank", date: "2026-12-09", basis: "I will call the bank on 9 December" }]] },
      { text: "Added." },
    ]);
    await run(id, "Reply by 16 December 2026. I will call the bank on 9 December.", model);
    const tasks = (await view(id)).items.filter((i) => i.kind === "task");
    expect(tasks.map((t) => t.due).sort()).toEqual(["2026-12-09", "2026-12-14"]);
  });
});

describe("item 15: one deadline per date", () => {
  it("refuses a second label on a date that has a deadline, keeps the same label idempotent, accepts another date", async () => {
    const id = await matter(null);
    const model = scriptedModel([
      { tools: [["record_deadline", { date: "2026-12-11", label: "Reply to Google" }], ["record_deadline", { date: "2026-12-11", label: "Deadline for the refund answer" }]] },
      { tools: [["record_deadline", { date: "2026-12-11", label: "Reply to Google" }], ["record_deadline", { date: "2026-12-18", label: "Second reminder" }]] },
      { text: "Recorded." },
    ]);
    await run(id, "They want an answer by 11 December 2026; a second reminder is due on 18 December 2026.", model);
    expect(model.seen[1]).toContain('already has the deadline \\"Reply to Google\\"');
    const deadlines = (await view(id)).items.filter((i) => i.kind === "deadline");
    expect(deadlines.map((i) => [i.due, i.label]).sort()).toEqual([["2026-12-11", "Reply to Google"], ["2026-12-18", "Second reminder"]]);
  });
});

describe("item 3: letter date and sender in draft_document", () => {
  const body = "[Your Name]\n[Your Address]\n\nZürich, 11. Dezember 2026\n\nSehr geehrte Damen und Herren\n\nBitte erklären Sie mir die Rechnung.\n\nVielen Dank; gerne bespreche ich das auch in einem kurzen Telefonat.\n\nFreundliche Grüsse\n[Your Name]";
  it("dates the head today and signs with the account name", async () => {
    const id = await matter(null);
    const model = scriptedModel([{ tools: [["draft_document", { title: "Antwort", body, to: "company" }]] }, { text: "Done." }]);
    await run(id, "Bitte antworten Sie bis 11. Dezember 2026.", model, { ownerName: "Andrea Example" });
    const v = await view(id);
    const draft = v.documents.find((d) => d.origin === "draft")!;
    const { readDocument } = await import("./store");
    const { openMatter } = await import("./store");
    const doc = (await readDocument(db, (await openMatter(db, MASTER, id, OWNER))!, draft.id))!;
    expect(doc.text).toContain("Zürich, 7. Dezember 2026");
    expect(doc.text).not.toContain("[Your Name]");
    expect(doc.text.trimEnd().endsWith("Freundliche Grüsse\nAndrea Example")).toBe(true);
    expect(doc.text.startsWith("Andrea Example\n[Your Address]\n\nZürich, 7. Dezember 2026")).toBe(true);
  });
});

describe("item 4: the amounts line", () => {
  const own = "I asked Example Cloud for a refund of USD 640.17. They collected USD 343.53 on 1 December 2026.";
  it("refuses an update_matter summary without the amounts line", async () => {
    const id = await matter(null, { summary: "" });
    const model = scriptedModel([{ tools: [["update_matter", { title: "Cloud refund", summary: "Billed twice.\nA refund is wanted.\nNext: wait." }]] }, { text: "Done." }]);
    await run(id, own, model);
    expect(model.seen[1]).toContain("Amounts: requested");
    expect((await view(id)).core.summary).toBe("");
  });
  it("tells the model once, in an existing matter whose summary lacks it, to update the summary", async () => {
    const id = await matter(null, { summary: "Billed twice.\nA refund is wanted." });
    const first = scriptedModel([{ text: "Noted." }]);
    await run(id, own, first);
    expect(first.seen[0]).toContain("The summary has no amounts line");
    const second = scriptedModel([{ text: "Noted." }]);
    await run(id, "Any news?", second);
    expect(second.seen[0]).not.toContain("The summary has no amounts line");
  });
});

describe("item 5: real stages", () => {
  it("emits reading → researching_law → drafting → checking, in order, each before its work", async () => {
    const id = await matter("CH-ZH", { title: "Invoice question", area: "billing" });
    const stages: string[] = [];
    const searchSolon = (async () => {
      stages.push("(solon ran)");
      return [];
    }) as never;
    const readLaw = (async ({ act, provision }: { act: string; provision: string }) => ({
      cite: act,
      collection: "Fedlex",
      result: { ok: true, article: { heading: `Art. ${provision}`, text: "Text in force.", url: `https://www.fedlex.admin.ch/eli/cc/27/317_321_377/de#art_${provision}`, inForceSince: "2026-01-01" } },
    })) as never;
    const model = scriptedModel([
      { tools: [["draft_document", { title: "Reply about the invoice", body: LETTER, to: "company" }]] },
      { text: "I drafted the reply [1]." },
    ]);
    await run(id, "Please write a short letter to the company about the invoice.", model, {
      searchSolon,
      readLaw,
      onStage: (s: string) => stages.push(s),
    });
    const order = stages.filter((s, i) => s !== stages[i - 1]);
    expect(order.slice(0, 5)).toEqual(["reading", "researching_law", "(solon ran)", "drafting", "checking"]);
  });
});
