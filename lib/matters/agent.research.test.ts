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
});
