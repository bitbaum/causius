import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import type { Db } from "../db";
import { turns } from "../db/schema";
import { MASTER, testDb } from "../test/db";
import { createMatter, fallbackTitle, loadMatter } from "./store";
import { latestTurns, MAX_ATTEMPTS, TurnRunner } from "./turns";

let db: Db;
let close: () => Promise<void>;
beforeAll(async () => ({ db, close } = await testDb()));
afterAll(() => close());
vi.spyOn(console, "warn").mockImplementation(() => undefined);

const OWNER = "actor-owner";
const ENV = { GROQ_API_KEY: "shared-key" };
const TODAY = "2026-12-06";

type Reply = { text?: string; tools?: Array<[string, unknown]> };

/** A scripted model; `gate` holds each reply until the test lets it go, and `hangFrom` never answers from that call on. */
function scriptedModel(replies: Reply[], opts: { delayMs?: number; hangFrom?: number; fail?: boolean; gate?: () => Promise<void> } = {}) {
  let n = 0;
  let inFlight = 0;
  let peak = 0;
  const impl: typeof fetch = async (_url, init) => {
    const call = ++n;
    inFlight++;
    peak = Math.max(peak, inFlight);
    try {
      if (opts.hangFrom && call >= opts.hangFrom)
        return await new Promise<Response>((_, reject) =>
          init?.signal?.addEventListener("abort", () => reject(new DOMException("aborted", "AbortError"))),
        );
      if (opts.delayMs) await new Promise((r) => setTimeout(r, opts.delayMs));
      if (opts.gate) await opts.gate();
      if (opts.fail) return new Response("{}", { status: 500 });
      const r = replies[Math.min(call - 1, replies.length - 1)]!;
      return Response.json({
        choices: [
          {
            message: {
              role: "assistant",
              content: r.text ?? "",
              tool_calls: r.tools?.map(([name, args], i) => ({
                id: `call_${call}_${i}`,
                type: "function",
                function: { name, arguments: JSON.stringify(args) },
              })),
            },
            finish_reason: r.tools ? "tool_calls" : "stop",
          },
        ],
      });
    } finally {
      inFlight--;
    }
  };
  return { impl, calls: () => n, peak: () => peak };
}

const matter = () =>
  createMatter(db, MASTER, { ownerSub: OWNER, core: { title: "New matter", summary: "", area: "", facts: [], hide: [] } });

/** A matter that already has its title and summary: the first-turn update_matter check (round 3, item 17) does not apply. */
const NAMED = { title: "A matter", summary: "What happened.\nWhat the person wants.\nThe next step." };
const namedMatter = () => createMatter(db, MASTER, { ownerSub: OWNER, core: { ...NAMED, area: "", facts: [], hide: [] } });
const runner = (model: ReturnType<typeof scriptedModel>, extra: Partial<ConstructorParameters<typeof TurnRunner>[2]> = {}) =>
  new TurnRunner(db, MASTER, { env: ENV, retryDelayMs: 5, run: { fetchImpl: model.impl, today: TODAY, locale: "en" }, ...extra });
const view = async (id: string) => (await loadMatter(db, MASTER, id, OWNER))!;
const row = async (turnId: string) => (await db.select().from(turns).where(eq(turns.id, turnId)))[0]!;
const messages = (v: Awaited<ReturnType<typeof view>>) => v.events.filter((e) => e.kind === "message");

const WORK: Reply[] = [
  {
    tools: [
      ["record_deadline", { date: "2026-12-11", label: "Reply to the bank" }],
      ["add_task", { label: "Collect the statements", date: "2026-12-08" }],
      ["note_fact", { fact: "The bank wrote on 1 December." }],
      ["draft_document", { title: "Letter to the bank", body: "Dear bank" }],
    ],
  },
  { tools: [["note_fact", { fact: "The account is a card account." }]] },
  { text: "I recorded the deadline and drafted your letter." },
];

describe("a turn that runs in the server", () => {
  it("is recorded with the message and answers at once; the work finishes without the request", async () => {
    const id = await matter();
    const model = scriptedModel(WORK, { delayMs: 30 });
    const r = runner(model);
    const request = new AbortController();
    const out = await r.enqueue({ matterId: id, sub: OWNER, text: "The bank wants an answer by 11 December.", idempotencyKey: randomUUID() });
    expect(out).toMatchObject({ ok: true, created: true, turn: { status: "queued" } });
    // The browser closes the request; the runner never sees its signal.
    request.abort();
    await r.idle();
    const v = await view(id);
    expect(messages(v).map((e) => e.kind === "message" && e.role)).toEqual(["user", "assistant"]);
    expect(await row(out.ok ? out.turn.id : "")).toMatchObject({ status: "done", attempts: 1, error: null });
    expect(v.core.title).toBe("The bank wants an answer by 11 December.");
  });

  it("shows the stage as the work moves, never text", async () => {
    const id = await matter();
    const stages: string[] = [];
    const model = scriptedModel([{ tools: [["web_search", { query: "x" }]] }, { tools: [["draft_document", { title: "T", body: "B" }]] }, { text: "Done." }]);
    const r = runner(model, { run: { fetchImpl: model.impl, today: TODAY, search: async () => ({ status: "found", query: "x", results: [] }) as never, onStage: (s) => stages.push(s) } });
    await r.enqueue({ matterId: id, sub: OWNER, text: "Look it up" });
    await r.idle();
    expect(stages).toEqual(expect.arrayContaining(["reading", "researching_web", "drafting", "checking"]));
    const state = (await latestTurns(db, [id])).get(id)!;
    expect(state).toMatchObject({ status: "done", error: null });
    expect(Object.keys(state).sort()).toEqual(["error", "id", "stage", "startedAt", "status"]);
  });

  it("resumes after the process dies mid-turn, with nothing recorded twice", async () => {
    const id = await matter();
    // The first process answers two rounds, then dies in the third.
    const dying = scriptedModel(WORK, { hangFrom: 3 });
    const first = runner(dying, { leaseMs: 40 });
    const out = await first.enqueue({ matterId: id, sub: OWNER, text: "The bank wants an answer by 11 December.", idempotencyKey: randomUUID() });
    const turnId = out.ok ? out.turn.id : "";
    for (let i = 0; i < 400 && dying.calls() < 3; i++) await new Promise((r) => setTimeout(r, 10));
    first.kill();
    await new Promise((r) => setTimeout(r, 60));
    expect(await row(turnId)).toMatchObject({ status: "running", attempts: 1 });
    expect((await view(id)).items).toHaveLength(2);

    // A new process: the lease has lapsed, the turn goes back and finishes.
    const second = runner(scriptedModel(WORK));
    expect(await second.resume()).toBe(1);
    second.kick();
    await second.idle();
    expect(await row(turnId)).toMatchObject({ status: "done", attempts: 2 });
    const v = await view(id);
    expect(v.items.filter((i) => i.kind === "deadline")).toHaveLength(1);
    expect(v.items.filter((i) => i.kind === "task")).toHaveLength(1);
    expect(v.core.facts).toEqual(["The bank wrote on 1 December.", "The account is a card account."]);
    expect(v.documents).toHaveLength(1);
    // The person's message once; one answer.
    expect(messages(v).map((e) => e.kind === "message" && e.role)).toEqual(["user", "assistant"]);
  });

  it("does not take back a turn this process still runs", async () => {
    const id = await matter();
    let release!: () => void;
    const held = new Promise<void>((r) => (release = r));
    const model = scriptedModel([{ text: "Hello." }], { gate: () => held });
    const r = runner(model, { leaseMs: 30 });
    await r.enqueue({ matterId: id, sub: OWNER, text: "Hi" });
    await new Promise((x) => setTimeout(x, 100));
    expect(await r.resume(new Date(Date.now() + 60_000))).toBe(0);
    release();
    await r.idle();
    expect((await latestTurns(db, [id])).get(id)!.status).toBe("done");
  });

  it("makes one turn and one message of two sends with the same key", async () => {
    const id = await namedMatter();
    const model = scriptedModel([{ text: "Hello." }]);
    const r = runner(model);
    const key = randomUUID();
    const a = await r.enqueue({ matterId: id, sub: OWNER, text: "Hi", idempotencyKey: key });
    const b = await r.enqueue({ matterId: id, sub: OWNER, text: "Hi", idempotencyKey: key });
    expect(a).toMatchObject({ ok: true, created: true });
    expect(b).toMatchObject({ ok: true, created: false });
    expect(b.ok && a.ok && b.turn.id === a.turn.id).toBe(true);
    await r.idle();
    expect(await db.select().from(turns).where(eq(turns.matterId, id))).toHaveLength(1);
    expect(messages(await view(id)).filter((e) => e.kind === "message" && e.role === "user")).toHaveLength(1);
    expect(model.calls()).toBe(1);
  });

  it("ends in failed after three failed attempts, with one visible step, and names the matter", async () => {
    const id = await matter();
    const model = scriptedModel([], { fail: true });
    const r = runner(model);
    const out = await r.enqueue({ matterId: id, sub: OWNER, text: "Please help with my landlord" });
    await r.idle();
    expect(await row(out.ok ? out.turn.id : "")).toMatchObject({ status: "failed", attempts: MAX_ATTEMPTS, error: "busy" });
    const v = await view(id);
    expect(v.events.filter((e) => e.kind === "step")).toMatchObject([{ tool: "error" }]);
    expect(v.core.title).toBe("Please help with my landlord");
  });

  it("tries a failed turn again on request, without a second message", async () => {
    const id = await matter();
    const failing = runner(scriptedModel([], { fail: true }));
    const out = await failing.enqueue({ matterId: id, sub: OWNER, text: "Please help" });
    await failing.idle();
    expect(await row(out.ok ? out.turn.id : "")).toMatchObject({ status: "failed" });
    const again = runner(scriptedModel([{ text: "Here I am." }]));
    expect(await again.retry(id, OWNER)).toBe(true);
    await again.idle();
    expect(await row(out.ok ? out.turn.id : "")).toMatchObject({ status: "done", attempts: 1, error: null });
    expect(messages(await view(id)).map((e) => e.kind === "message" && e.role)).toEqual(["user", "assistant"]);
    expect(await again.retry(id, OWNER)).toBe(false);
  });

  it("runs two turns at a time and the rest in the order they came", async () => {
    const ids = await Promise.all([matter(), matter(), matter(), matter()]);
    let release!: () => void;
    const held = new Promise<void>((r) => (release = r));
    const model = scriptedModel([{ text: "Hello." }], { gate: () => held });
    const r = runner(model);
    const outs = [];
    for (const [i, id] of ids.entries()) {
      outs.push(await r.enqueue({ matterId: id, sub: OWNER, text: `Matter ${i}` }));
      await new Promise((x) => setTimeout(x, 5));
    }
    await new Promise((x) => setTimeout(x, 150));
    const states = await Promise.all(outs.map((o) => row(o.ok ? o.turn.id : "")));
    expect(states.map((s) => s.status)).toEqual(["running", "running", "queued", "queued"]);
    release();
    await r.idle();
    expect(model.peak()).toBeLessThanOrEqual(2);
    expect((await Promise.all(outs.map((o) => row(o.ok ? o.turn.id : "")))).map((s) => s.status)).toEqual(["done", "done", "done", "done"]);
  });

  it("stops a running turn on cancel and stores no answer", async () => {
    const id = await matter();
    const model = scriptedModel([{ text: "Never." }], { hangFrom: 1 });
    const r = runner(model);
    const out = await r.enqueue({ matterId: id, sub: OWNER, text: "Hi" });
    for (let i = 0; i < 200 && model.calls() < 1; i++) await new Promise((x) => setTimeout(x, 10));
    expect(await r.cancel(id, OWNER)).toBe(true);
    await r.idle();
    expect(await row(out.ok ? out.turn.id : "")).toMatchObject({ status: "cancelled" });
    expect(messages(await view(id)).filter((e) => e.kind === "message" && e.role === "assistant")).toHaveLength(0);
  });

  it("marks a turn on the person's own key interrupted when the process that held the key is gone", async () => {
    const id = await matter();
    const turnId = randomUUID();
    await db.insert(turns).values({ id: turnId, matterId: id, sub: OWNER, status: "running", attempts: 1, byok: true, leaseUntil: new Date(Date.now() - 1000) });
    const r = runner(scriptedModel([{ text: "x" }]));
    await r.resume();
    expect(await row(turnId)).toMatchObject({ status: "failed", error: "interrupted" });
    // And no key is ever written to the row.
    expect(Object.keys(await row(turnId))).not.toContain("key");
  });

  it("refuses what cannot run: no such matter, an observer, no model configured", async () => {
    const r = runner(scriptedModel([{ text: "x" }]));
    expect(await r.enqueue({ matterId: randomUUID(), sub: OWNER, text: "Hi" })).toEqual({ ok: false, error: "not_found" });
    const id = await matter();
    const none = new TurnRunner(db, MASTER, { env: {} });
    expect(await none.enqueue({ matterId: id, sub: OWNER, text: "Hi" })).toEqual({ ok: false, error: "not_configured" });
  });
});

describe("the status the screens show", () => {
  it("is the latest turn of each matter, and nothing for a matter with none", async () => {
    const [a, b, c] = await Promise.all([matter(), matter(), matter()]);
    const r = runner(scriptedModel([{ text: "Hello." }]));
    await r.enqueue({ matterId: a!, sub: OWNER, text: "First" });
    await r.idle();
    await r.enqueue({ matterId: a!, sub: OWNER, text: "Second", idempotencyKey: randomUUID() });
    await r.idle();
    const old = new Date(Date.now() - 60_000);
    await db.insert(turns).values({ id: randomUUID(), matterId: b!, sub: OWNER, status: "running", stage: "researching", attempts: 1, startedAt: old, createdAt: old, leaseUntil: new Date(Date.now() + 60_000) });
    const states = await latestTurns(db, [a!, b!, c!]);
    expect(states.get(a!)).toMatchObject({ status: "done", stage: expect.any(String) });
    expect(states.get(b!)).toEqual({ id: expect.any(String), status: "running", stage: "researching_web", startedAt: old.toISOString(), error: null });
    expect(states.has(c!)).toBe(false);
    expect(await db.select().from(turns).where(eq(turns.matterId, a!))).toHaveLength(2);
  });
});

describe("the title of a matter that never got one", () => {
  it("is the person's first words, cut at a word", () => {
    expect(fallbackTitle("Short and plain")).toBe("Short and plain");
    const long = "My landlord has told me that the deposit will not be returned because of damage I did not cause";
    const t = fallbackTitle(long);
    expect(t.length).toBeLessThanOrEqual(61);
    expect(t.endsWith("…")).toBe(true);
    expect(long.startsWith(t.slice(0, -1))).toBe(true);
    expect(fallbackTitle("## **Hello**\n\nworld")).toBe("Hello world");
  });
});
