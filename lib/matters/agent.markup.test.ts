import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Db } from "../db";
import { MASTER, testDb } from "../test/db";
import { scriptedModel, solonHit } from "../test/scripted";
import { runTurn } from "./agent";
import { addDocument, appendMessage, createMatter, loadMatter, openMatter } from "./store";

let db: Db;
let close: () => Promise<void>;
beforeAll(async () => ({ db, close } = await testDb()));
afterAll(() => close());

const OWNER = "actor-owner";
const ENV = { GROQ_API_KEY: "shared-key" };
/** The stored answer on the live site, 7 Dec (QA matter A). */
const LIVE = `[tool search_law] <parameter=terms> ["Mietvertrag", "Kündigung", "Zürich"] </parameter> <parameter=places> ["ZH"] </parameter> </function> </tool_call>`;
const MARKUP = /<parameter|\[tool |<\/tool_call>|<function=/;

const matter = () => createMatter(db, MASTER, { ownerSub: OWNER, jurisdiction: "CH-ZH", core: { title: "New matter", summary: "", area: "", facts: [], hide: [] } });
const view = async (id: string) => (await loadMatter(db, MASTER, id, OWNER))!;
const base = { master: MASTER, sub: OWNER, env: ENV, locale: "en" as const, today: "2026-12-07" };

describe("tool calls written as markup", () => {
  it("runs the live XML in a round with tools, then ends with a real answer", async () => {
    const id = await matter();
    let searched: readonly string[] = [];
    const model = scriptedModel([
      { text: LIVE },
      { text: "A notice of termination can be challenged when it is contrary to good faith [1]." },
    ]);
    await runTurn({
      ...base, db, matterId: id, fetchImpl: model.impl, text: "My landlord in Zurich ended my lease.",
      searchSolon: async (input) => {
        searched = input.terms;
        return solonHit();
      },
    });
    expect(searched).toEqual(["Mietvertrag", "Kündigung", "Zürich"]);
    const v = await view(id);
    expect(v.events.some((e) => e.kind === "step" && e.tool === "search_law")).toBe(true);
    const last = v.events.filter((e) => e.kind === "message").at(-1)!;
    expect(last.kind === "message" && last.text).toContain("good faith [1]");
    // The loop's own result wrapper is no longer "[tool x]", so there is nothing to imitate.
    expect(model.seen[1]).toContain("Result of search_law:");
    expect(model.seen[1]).not.toContain("[tool search_law]");
  });

  it("never stores the markup when the model writes it in the last round", async () => {
    const id = await matter();
    const model = scriptedModel([{ text: LIVE }]);
    await runTurn({ ...base, db, matterId: id, fetchImpl: model.impl, text: "My landlord in Zurich ended my lease.", searchSolon: solonHit });
    const messages = (await view(id)).events.filter((e) => e.kind === "message");
    for (const e of messages) expect(e.kind === "message" && e.text).not.toMatch(MARKUP);
  });

  it("refuses to store an assistant message or a draft that is only markup, and strips it from one with prose", async () => {
    const id = await matter();
    const m = (await openMatter(db, MASTER, id, OWNER))!;
    await appendMessage(db, m, { actor: "agent", role: "assistant", text: LIVE });
    const none = await addDocument(db, m, { name: "Letter", mime: "text/markdown", origin: "draft", text: LIVE, bySub: "agent" });
    expect(none).toBe("");
    await addDocument(db, m, { name: "Letter 2", mime: "text/markdown", origin: "draft", text: `Dear Sir,\n\nPlease explain the invoice.\n\n${LIVE}`, bySub: "agent" });
    const v = await view(id);
    expect(v.events.filter((e) => e.kind === "message")).toEqual([]);
    expect(v.documents.map((d) => d.name)).toEqual(["Letter 2"]);
  });
});
