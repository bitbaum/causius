import { afterAll, beforeAll, describe, expect, it } from "vitest";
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
  let n = 0;
  const impl: typeof fetch = async () => {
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
  return impl;
}

const matter = () => createMatter(db, MASTER, { ownerSub: OWNER, core: { title: "New matter", summary: "", area: "", facts: [], hide: [] } });
const view = async (id: string) => (await loadMatter(db, MASTER, id, OWNER))!;

describe("sources", () => {
  it("labels an answer unverified when operational claims have no source, and says plainly that search was down", async () => {
    const id = await matter();
    const claim = "Click Billing, then open the usage dashboard and export your audit log.";
    await runTurn({
      db, master: MASTER, matterId: id, sub: OWNER, env: ENV, locale: "en", today: "2026-12-06",
      fetchImpl: scriptedModel([{ tools: [["web_search", { query: "export audit log" }]] }, { text: claim }]),
      search: async (query) => ({ status: "could_not_look", query, attempts: [] }) as never,
      text: "How do I export my billing history?",
    });
    const v = await view(id);
    expect(v.events.filter((e) => e.kind === "step").map((e) => e.kind === "step" && e.tool)).toContain("unverified");
    const answer = v.events.filter((e) => e.kind === "message").at(-1)!;
    expect(answer).toMatchObject({ role: "assistant" });
    expect(answer.kind === "message" && answer.text).toContain("I could not look this up");
  });

  it("keeps what was read but not cited, apart from what the answer cites", async () => {
    const id = await matter();
    await runTurn({
      db, master: MASTER, matterId: id, sub: OWNER, env: ENV, locale: "en", today: "2026-12-06",
      fetchImpl: scriptedModel([{ tools: [["web_search", { query: "notice period" }]] }, { text: "The notice period is stated by the provider [1]." }]),
      search: async (query) => ({
        status: "found", query,
        results: [
          { title: "Provider terms", url: "https://example.org/terms", snippet: "Notice period: 30 days" },
          { title: "Forum thread", url: "https://example.org/forum", snippet: "People say 14 days" },
        ],
      }) as never,
      text: "What is the notice period?",
    });
    const answer = (await view(id)).events.filter((e) => e.kind === "message").at(-1)!;
    expect(answer.kind === "message" && answer.sources).toEqual([{ id: "1", title: "Provider terms", url: "https://example.org/terms" }]);
    expect(answer.kind === "message" && answer.consulted).toEqual([{ id: "2", title: "Forum thread", url: "https://example.org/forum" }]);
  });
});
