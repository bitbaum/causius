import { randomUUID } from "node:crypto";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { setDb, type Db } from "@/lib/db";
import { helpers, user } from "@/lib/db/schema";
import { MASTER, testDb } from "@/lib/test/db";

/** The room over HTTP: what each account gets back, and which model a request may reach. Synthetic accounts only. */
const who = vi.hoisted(() => ({ sub: "" }));
vi.mock("@/lib/auth", () => ({ auth: async () => (who.sub ? { actorId: who.sub, user: { name: "Fixture", image: null } } : null) }));
vi.mock("@bitbaum/mail-kit", () => ({ conventionalFrom: () => "from@example.invalid", sendMail: async () => ({ sent: true }) }));
vi.mock("next-intl/server", () => ({ getTranslations: async () => (key: string) => key }));

const { GET, DELETE: DELETE_MATTER } = await import("./[id]/route");
const { POST: CREATE } = await import("./route");
const { POST: WRITE } = await import("./[id]/messages/route");
const { POST: INVITE, DELETE: REMOVE } = await import("./[id]/room/route");
const { POST: CONTACT } = await import("./[id]/contacts/route");
const { POST: ACCEPT } = await import("../room-invites/[id]/route");

const CLIENT = "http-client";
const ADVISOR = "http-advisor";
const STRANGER = "http-stranger";
let db: Db;
let close: () => Promise<void>;
const helperId = randomUUID();

const at = (id: string) => ({ params: Promise.resolve({ id }) });
const send = (body: unknown, method = "POST") =>
  new Request("https://causius.example.invalid/api", { method, headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
async function as<T>(sub: string, call: () => Promise<T>): Promise<T> {
  who.sub = sub;
  return call();
}

beforeAll(async () => {
  ({ db, close } = await testDb());
  setDb(db);
  await db.insert(user).values([CLIENT, ADVISOR, STRANGER].map((id) => ({ id, name: "Fixture", email: `${id}@example.invalid`, emailVerified: true })));
  await db.insert(helpers).values({ id: helperId, sub: ADVISOR, name: "Fixture provider", kind: "advisor", status: "listed" });
});
beforeEach(() => {
  vi.stubEnv("DATABASE_URL", "postgres://in-process");
  vi.stubEnv("CAUSIUS_MASTER_KEY", MASTER.toString("base64"));
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});
afterAll(async () => {
  setDb(undefined);
  await close();
});

async function newMatter(): Promise<string> {
  const r = await as(CLIENT, () => CREATE(send({ title: "Invoice" })));
  expect(r.status).toBe(201);
  return ((await r.json()) as { id: string }).id;
}

describe("the room over HTTP", () => {
  it("lets in the invited account only, and answers 404 to everyone else, before and after removal", async () => {
    vi.stubEnv("CAUSIUS_CASE_SPACE", "1");
    const id = await newMatter();
    const target = { helperId };
    const noConsent = await as(CLIENT, () => INVITE(send({ target, consent: false, locale: "en" }), at(id)));
    expect([noConsent.status, await noConsent.json()]).toEqual([409, { error: "consent_required" }]);
    expect((await as(STRANGER, () => INVITE(send({ target, consent: true, locale: "en" }), at(id)))).status).toBe(404);
    const invited = await as(CLIENT, () => INVITE(send({ target, consent: true, locale: "en" }), at(id)));
    expect(invited.status).toBe(201);
    const { inviteId } = (await invited.json()) as { inviteId: string };

    // A forwarded link: signed in, but not the invited account.
    expect((await as(STRANGER, () => ACCEPT(send({}), at(inviteId)))).status).toBe(404);
    expect((await as(ADVISOR, () => GET(send({}), at(id)))).status).toBe(404);
    expect((await as(ADVISOR, () => ACCEPT(send({}), at(inviteId)))).status).toBe(200);

    expect((await as(ADVISOR, () => WRITE(send({ text: "I read the invoice." }), at(id)))).status).toBe(201);
    // A contact with someone outside: written by the advisor, read by the client, closed to everyone else.
    const contact = { action: "log", contactId: randomUUID(), entry: { date: "2026-12-01", with: "Example Ltd", kind: "call", line: "Asked for the invoice." } };
    expect((await as(ADVISOR, () => CONTACT(send(contact), at(id)))).status).toBe(200);
    expect((await as(ADVISOR, () => CONTACT(send({ ...contact, action: "hide", text: "Not shown" }), at(id)))).status).toBe(403);
    expect((await as(STRANGER, () => CONTACT(send({ ...contact, contactId: randomUUID() }), at(id)))).status).toBe(404);
    expect((await as(ADVISOR, () => CONTACT(send({ ...contact, entry: {} }), at(id)))).status).toBe(400);
    const listed = (await (await as(CLIENT, () => GET(send({}), at(id)))).json()) as { contacts: unknown };
    expect(listed.contacts).toEqual([expect.objectContaining({ mine: false, shown: expect.objectContaining({ with: "Example Ltd" }) })]);

    const seen = (await (await as(CLIENT, () => GET(send({}), at(id)))).json()) as { matter: { events: { text?: string }[] }; room: unknown };
    expect(seen.matter.events.some((e) => e.text === "I read the invoice.")).toBe(true);
    expect(seen.room).toMatchObject({ shared: true, member: { role: "advisor", badge: { badge: "stated" } } });
    expect((await as(STRANGER, () => GET(send({}), at(id)))).status).toBe(404);
    // Role rights: a member neither removes, invites nor deletes.
    expect((await as(ADVISOR, () => REMOVE(send({ inviteId }, "DELETE"), at(id)))).status).toBe(404);
    expect((await as(ADVISOR, () => INVITE(send({ target: { email: "x@example.invalid" }, consent: true, locale: "en" }), at(id)))).status).toBe(404);
    expect((await as(ADVISOR, () => DELETE_MATTER(send({}), at(id)))).status).toBe(403);

    expect((await as(CLIENT, () => REMOVE(send({ inviteId }, "DELETE"), at(id)))).status).toBe(200);
    expect((await as(ADVISOR, () => GET(send({}), at(id)))).status).toBe(404);
    expect((await as(ADVISOR, () => WRITE(send({ text: "Still here?" }), at(id)))).status).toBe(404);
  });

  it("does not exist with the flag off", async () => {
    vi.stubEnv("CAUSIUS_CASE_SPACE", undefined);
    const id = await newMatter();
    expect((await as(CLIENT, () => INVITE(send({ target: { helperId }, consent: true, locale: "en" }), at(id)))).status).toBe(404);
    expect((await as(ADVISOR, () => ACCEPT(send({}), at(randomUUID())))).status).toBe(404);
    const body = (await (await as(CLIENT, () => GET(send({}), at(id)))).json()) as Record<string, unknown>;
    expect(body.matter).toBeTruthy();
    expect(body).not.toHaveProperty("room");
  });
});

describe("the model a browser asks for", () => {
  const PAID = "anthropic/claude-opus-latest";
  it("never reaches our key when it is not free, on a new matter or a message", async () => {
    vi.stubEnv("CAUSIUS_CASE_SPACE", undefined);
    vi.stubEnv("GROQ_API_KEY", undefined);
    vi.stubEnv("OPENROUTER_API_KEY", "fixture");
    vi.stubEnv("CAUSIUS_MODEL", PAID);
    const asked: string[] = [];
    vi.stubGlobal("fetch", async (_url: unknown, init?: RequestInit) => {
      const model = /"model":"([^"]+)"/.exec(String(init?.body ?? ""))?.[1];
      if (model) asked.push(model);
      return Response.json({ choices: [{ message: { role: "assistant", content: "Noted." }, finish_reason: "stop" }] });
    });
    const created = await as(CLIENT, () => CREATE(send({ text: "Hello there.", model: PAID, locale: "en" })));
    const { id } = (await created.json()) as { id: string };
    await vi.waitFor(() => expect(asked.length).toBeGreaterThan(0), 10_000);
    const before = asked.length;
    expect((await as(CLIENT, () => WRITE(send({ text: "And again.", model: PAID, locale: "en" }), at(id)))).status).toBe(202);
    await vi.waitFor(async () => {
      expect(asked.length).toBeGreaterThan(before);
      const { turn } = (await (await as(CLIENT, () => GET(send({}), at(id)))).json()) as { turn: { status: string } };
      expect(["done", "failed"]).toContain(turn.status);
    }, 15_000);
    expect(asked.every((m) => m.endsWith(":free") || m === "openrouter/free")).toBe(true);
  });
});
