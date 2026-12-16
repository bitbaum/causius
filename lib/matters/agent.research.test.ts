import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import type { Db } from "../db";
import { MASTER, testDb } from "../test/db";
import { runTurn } from "./agent";
import { createMatter, loadMatter } from "./store";

let db: Db;
let close: () => Promise<void>;
beforeAll(async () => ({ db, close } = await testDb()));
afterAll(() => close());

const OWNER = "actor-owner";
const ENV = { GROQ_API_KEY: "shared-key" };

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
            tool_calls: r.tools?.map(([name, args], i) => ({ id: `c${n}_${i}`, type: "function", function: { name, arguments: JSON.stringify(args) } })),
          },
          finish_reason: r.tools ? "tool_calls" : "stop",
        },
      ],
    });
  };
  return { impl, seen };
}

const matter = () => createMatter(db, MASTER, { ownerSub: OWNER, core: { title: "New matter", summary: "", area: "", facts: [], hide: [] } });
const view = async (id: string) => (await loadMatter(db, MASTER, id, OWNER))!;
const tools = async (id: string) => (await view(id)).events.filter((e) => e.kind === "step").map((e) => e.kind === "step" && e.tool);
const lastText = async (id: string) => {
  const e = (await view(id)).events.filter((e) => e.kind === "message").at(-1)!;
  return e.kind === "message" ? e.text : "";
};

const foundSearch = async (query: string) =>
  ({ status: "found", query, provider: "t", attempts: [], results: [{ title: "Vendor terms", url: "https://vendor.example/terms", snippet: "Refunds within 14 days" }] }) as never;
const readOr = async ({ act, provision }: { act: string; provision: string }) => ({
  cite: `${act} (SR 220)`,
  collection: "Fedlex",
  result: { ok: true as const, article: { heading: `Art. ${provision}`, text: "Wer die Erfüllung nicht bewirkt…", url: "https://www.fedlex.admin.ch/eli/cc/27/317_321_377/de#art_97", inForceSince: "2026-01-01" } },
});
const base = { master: MASTER, sub: OWNER, env: ENV, locale: "en" as const, today: "2026-12-06" };

describe("research before drafting", () => {
  it("corrects a draft written with no research, then labels it unverified when it stays unresearched", async () => {
    const id = await matter();
    const model = scriptedModel([
      { tools: [["draft_document", { title: "Refund request", to: "company", body: "Dear Sir or Madam,\n\nI ask for a refund of my last invoice. Thank you for your help." }]] },
      { text: "I drafted a refund request for you. The vendor must answer within its own policy period, and you are entitled to ask." },
    ]);
    await runTurn({ ...base, db, matterId: id, fetchImpl: model.impl, text: "The vendor billed me twice.", search: foundSearch });
    // The correction was sent, and a model that still does not research ends labelled.
    expect(model.seen.some((b) => b.includes("Nothing was researched this turn"))).toBe(true);
    expect(await tools(id)).toContain("unverified");
  });

  it("is satisfied once the model researches after the correction", async () => {
    const id = await matter();
    const model = scriptedModel([
      { tools: [["draft_document", { title: "Refund request", to: "company", body: "Dear Sir or Madam,\n\nI ask for a refund of my last invoice. Thank you." }]] },
      { text: "I drafted a refund request." },
      { tools: [["web_search", { query: "vendor refund policy" }], ["read_page", { url: "https://vendor.example/terms" }]] },
      { text: "The vendor's terms allow refunds within 14 days [1]." },
    ]);
    await runTurn({
      ...base, db, matterId: id, fetchImpl: model.impl, text: "The vendor billed me twice.", search: foundSearch,
      read: async () => ({ ok: true, title: "Vendor terms", text: "Refunds within 14 days", truncated: false }) as never,
    });
    expect(await tools(id)).not.toContain("unverified");
    expect(await lastText(id)).toContain("[1]");
  });

  it("refuses a draft that cites a provision nobody read, and stores it once it was read", async () => {
    const id = await matter();
    const body = "Sehr geehrte Damen und Herren\n\nGemäss Art. 97 OR bitte ich um Erfüllung. Freundliche Grüsse";
    const refused = scriptedModel([
      { tools: [["draft_document", { title: "Brief", to: "company", body }]] },
      { text: "Done." },
    ]);
    await runTurn({ ...base, db, matterId: id, fetchImpl: refused.impl, text: "Help", search: foundSearch, readLaw: readOr as never });
    expect(refused.seen[1]).toContain("not stored: cites Art. 97 OR, which was not read; read it with read_law or remove the citation");
    expect((await view(id)).documents).toEqual([]);

    const ok = await matter();
    const read = scriptedModel([
      { tools: [["read_law", { act: "OR", article: "97" }], ["draft_document", { title: "Brief", to: "company", body: `${body} [1]` }]] },
      { text: "Gemäss Art. 97 OR [1] ist die Erfüllung geschuldet." },
    ]);
    await runTurn({ ...base, db, matterId: ok, fetchImpl: read.impl, text: "Help", search: foundSearch, readLaw: readOr as never });
    expect((await view(ok)).documents).toMatchObject([{ name: "Brief", origin: "draft" }]);
  });

  it("refuses a draft that refers to a source number that does not exist", async () => {
    const id = await matter();
    const model = scriptedModel([
      { tools: [["draft_document", { title: "Brief", to: "company", body: "Dear Sir, as set out in [3], please refund. Thank you." }]] },
      { text: "Done." },
    ]);
    await runTurn({ ...base, db, matterId: id, fetchImpl: model.impl, text: "Help", search: foundSearch });
    expect(model.seen[1]).toContain("not stored: the draft cites [3]");
    expect((await view(id)).documents).toEqual([]);
  });

  it("leaves a search_failed step when search could not be reached, and logs the round without text", async () => {
    const id = await matter();
    const info = vi.spyOn(console, "info").mockImplementation(() => {});
    const model = scriptedModel([{ tools: [["web_search", { query: "my secret query" }]] }, { text: "I could not look this up." }]);
    await runTurn({
      ...base, db, matterId: id, fetchImpl: model.impl, text: "Help",
      search: async (query) => ({ status: "could_not_look", query, attempts: [] }) as never,
    });
    const steps = (await view(id)).events.filter((e) => e.kind === "step");
    expect(steps).toMatchObject([{ tool: "search_failed", summary: "search unreachable" }]);
    expect(JSON.stringify(steps)).not.toContain("secret");
    const logged = info.mock.calls.map((c) => String(c[0]));
    expect(logged[0]).toMatch(/^\[turn\] round 0 served=\S+ calls=web_search sources=0$/);
    expect(logged.join("\n")).not.toContain("secret");
    info.mockRestore();
  });

  it("refuses an amount the person never gave, and stores the draft with a placeholder", async () => {
    const id = await matter();
    const model = scriptedModel([
      { tools: [["web_search", { query: "Mietrecht Zürich" }], ["draft_document", { title: "Mahnung", to: "company", body: "Sehr geehrte Damen und Herren\n\nSie schulden Mietrückstände von 800 CHF. Freundliche Grüsse" }]] },
      { tools: [["draft_document", { title: "Mahnung", to: "company", body: "Sehr geehrte Damen und Herren\n\nZur Miete von [Betrag] CHF bitte ich um eine Rückmeldung. Freundliche Grüsse" }]] },
      { text: "Done [1]." },
    ]);
    await runTurn({ ...base, db, matterId: id, fetchImpl: model.impl, search: foundSearch, text: "My landlord wrote about my rent." });
    expect(model.seen[1]).toContain("not stored: 800 CHF is not in the person's documents or words");
    expect((await view(id)).documents).toMatchObject([{ name: "Mahnung" }]);
  });
});

describe("draft language", () => {
  const german = "Sehr geehrte Damen und Herren, ich bitte Sie, die Rechnung vom letzten Monat zu prüfen und mir die Gründe für den Betrag mitzuteilen. Die Zahlung ist nicht erfolgt. Ich bin mit dem Vertrag nicht einverstanden und habe die Leistung nicht erhalten. Vielen Dank für Ihre Hilfe und freundliche Grüsse";

  it("refuses a German draft for an English reader once, and stores it when a reason is given", async () => {
    const id = await matter();
    const model = scriptedModel([
      { tools: [["web_search", { query: "vendor policy" }], ["draft_document", { title: "Brief", to: "company", body: german }]] },
      { tools: [["draft_document", { title: "Brief", to: "authority", language: "de", reason: "The recipient is a German-speaking authority", body: german }]] },
      { text: "Done [1]. The letter is in German because the authority is German-speaking." },
    ]);
    await runTurn({ ...base, db, matterId: id, fetchImpl: model.impl, search: foundSearch, text: "Please write to the office about my invoice." });
    expect(model.seen[1]).toContain("not stored: the draft is written in DE, but the person reads English");
    expect((await view(id)).documents).toMatchObject([{ name: "Brief" }]);
  });
});

describe("duplicate drafts", () => {
  const read = async (id: string) => {
    const { openMatter, readDocument } = await import("./store");
    const m = (await openMatter(db, MASTER, id, OWNER))!;
    const docs = (await view(id)).documents;
    return Promise.all(docs.map(async (d) => ({ name: d.name, text: (await readDocument(db, { ...m, sees: "full" }, d.id))!.text })));
  };
  const body = (extra = "") => `Dear Sir or Madam,\n\nI was charged twice for invoice 4455667 and ask you to refund the second payment.${extra}\n\nThank you for your help.`;

  it("two overlapping drafts in one reply become one document, updated in place", async () => {
    const id = await matter();
    const model = scriptedModel([
      { tools: [["web_search", { query: "refund policy" }], ["draft_document", { title: "Refund request", to: "company", body: body() }], ["draft_document", { title: "Letter about the double charge", to: "company", body: body(" I am happy to talk by phone.") }]] },
      { text: "Done [1]." },
    ]);
    await runTurn({ ...base, db, matterId: id, fetchImpl: model.impl, search: foundSearch, text: "I was charged twice, invoice 4455667." });
    const docs = await read(id);
    expect(docs).toHaveLength(1);
    expect(docs[0]).toMatchObject({ name: "Letter about the double charge" });
    expect(docs[0]!.text).toContain("happy to talk by phone");
    expect(model.seen[1]).toContain("updated document ");
  });

  it("keeps a letter to a different addressee apart", async () => {
    const id = await matter();
    const model = scriptedModel([
      { tools: [["web_search", { query: "x" }], ["draft_document", { title: "Refund request", to: "company", body: body() }], ["draft_document", { title: "Complaint to the authority", to: "authority", body: body(" I ask the office to note the matter.") }]] },
      { text: "Done [1]." },
    ]);
    await runTurn({ ...base, db, matterId: id, fetchImpl: model.impl, search: foundSearch, text: "I was charged twice, invoice 4455667." });
    expect(await read(id)).toHaveLength(2);
  });

  it("is restart-safe: the same call twice stores one document", async () => {
    const id = await matter();
    const call = ["draft_document", { title: "Refund request", to: "company", body: body() }] as [string, unknown];
    for (let i = 0; i < 2; i++) {
      const model = scriptedModel([{ tools: [["web_search", { query: "x" }], call] }, { text: "Done [1]." }]);
      await runTurn({ ...base, db, matterId: id, fetchImpl: model.impl, search: foundSearch, text: "I was charged twice, invoice 4455667." });
    }
    expect(await read(id)).toHaveLength(1);
  });

  it("revises a named draft with replaces, even when the purposes look different", async () => {
    const id = await matter();
    const first = scriptedModel([{ tools: [["web_search", { query: "x" }], ["draft_document", { title: "Refund request", to: "company", body: body() }]] }, { text: "Done [1]." }]);
    await runTurn({ ...base, db, matterId: id, fetchImpl: first.impl, search: foundSearch, text: "I was charged twice, invoice 4455667." });
    const docId = (await view(id)).documents[0]!.id;
    const second = scriptedModel([{ tools: [["web_search", { query: "x" }], ["draft_document", { title: "Totally new wording", to: "company", replaces: docId, body: "Good day. Please look at my invoice again. Thanks." }]] }, { text: "Done [1]." }]);
    await runTurn({ ...base, db, matterId: id, fetchImpl: second.impl, search: foundSearch, text: "Shorter please." });
    const docs = await read(id);
    expect(docs).toMatchObject([{ name: "Totally new wording" }]);
    expect((await view(id)).documents[0]!.id).toBe(docId);
  });
});

describe("Swiss law for a cited answer (round 3, items 2 and 13)", () => {
  const chMatter = () => createMatter(db, MASTER, { ownerSub: OWNER, jurisdiction: "CH", core: { title: "Refund", summary: "Billed twice.\nWants a refund.\nWrite to them.", area: "", facts: [], hide: [] } });
  const LIVE = "Google's billing terms govern this refund rather than Swiss statute [1]. Ask for an itemised statement.";

  it("asks for the law, and stores the answer labelled unverified when it never reads any", async () => {
    const id = await chMatter();
    const model = scriptedModel([{ tools: [["web_search", { query: "google cloud refund" }]] }, { text: LIVE }]);
    const readNone = async () => ({ cite: "OR (SR 220)", collection: "Fedlex", result: { ok: false as const, reason: "no_such_article" as const } });
    await runTurn({ ...base, db, matterId: id, fetchImpl: model.impl, search: foundSearch, searchSolon: async () => [], readLaw: readNone as never, text: "Please cite the rules you rely on." });
    expect(model.seen.some((b) => b.includes("search_law or read_law"))).toBe(true);
    expect(await tools(id)).toContain("unverified");
  });

  it("is satisfied once the law is read and cited", async () => {
    const id = await chMatter();
    const model = scriptedModel([
      { tools: [["web_search", { query: "google cloud refund" }], ["read_law", { act: "OR", article: "62" }]] },
      { text: "A payment made without a valid reason can be claimed back [2]; the provider's terms describe the process [1]." },
    ]);
    await runTurn({ ...base, db, matterId: id, fetchImpl: model.impl, search: foundSearch, readLaw: readOr as never, text: "Please cite the rules you rely on." });
    expect(model.seen).toHaveLength(2);
    expect(await tools(id)).not.toContain("unverified");
  });

  it("labels an answer that admits it found no provision (QA matter B)", async () => {
    const id = await matter();
    const model = scriptedModel([
      { tools: [["web_search", { query: "invoice dispute" }]] },
      { text: "I could not locate a specific provision on payment periods; based on general commercial practice, invoices are paid on time [1]." },
    ]);
    await runTurn({ ...base, db, matterId: id, fetchImpl: model.impl, search: foundSearch, text: "Is the invoice due?" });
    expect(await tools(id)).toContain("unverified");
  });
});
