import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { Db } from "../db";
import { helpers, roomContactLog, user } from "../db/schema";
import { reviewCredential, saveHelper, submitCredential } from "../helpers/store";
import { MASTER, testDb } from "../test/db";
import { acceptRoomInvite, inviteToRoom, removeRoomInvite } from "./case-space";
import { changeContact, listContacts, type ContactChange } from "./contacts";
import { addDocument, createMatter, openMatter } from "./store";

/** The timeline of outside contacts: who may write, hide and ask, and what each reader gets. Synthetic accounts only. */
const CLIENT = "contacts-client";
const COUNSEL = "contacts-counsel";
const ADVISOR = "contacts-advisor";
const STRANGER = "contacts-stranger";
let db: Db;
let close: () => Promise<void>;
let lawyer: string;
let advisor: string;

beforeAll(async () => {
  ({ db, close } = await testDb());
  await db.insert(user).values([CLIENT, COUNSEL, ADVISOR, STRANGER].map((id) => ({
    id, name: "Fixture account", email: `${id}@example.invalid`, emailVerified: true, twoFactorEnabled: true,
  })));
  lawyer = await saveHelper(db, COUNSEL, { kind: "lawyer", name: "Advocata Nord", jurisdictions: ["CH-ZH"], languages: ["de"], status: "listed" });
  const credential = await submitCredential(db, MASTER, COUNSEL, {
    jurisdiction: "CH-ZH", legalName: "Anna Beispiel", registerNumber: "ZH-0000", registerUrl: "https://register.example/anna",
  });
  await reviewCredential(db, MASTER, "contacts-reviewer", credential, { action: "verify" });
  advisor = randomUUID();
  await db.insert(helpers).values({ id: advisor, sub: ADVISOR, name: "Fixture provider", kind: "advisor", status: "listed" });
});
beforeEach(() => vi.stubEnv("CAUSIUS_CASE_SPACE", "1"));
afterEach(() => vi.unstubAllEnvs());
afterAll(() => close());

const matter = () => createMatter(db, MASTER, { ownerSub: CLIENT, core: { title: "Deposit", summary: "", area: "", facts: [], hide: [] } });
async function join(id: string, sub: string, helperId: string, observer = false) {
  const invite = (await inviteToRoom(db, id, CLIENT, { target: { helperId }, consent: true, locale: "en", observer }))!;
  expect(await acceptRoomInvite(db, MASTER, invite.id, sub)).toBe(id);
  return invite.id;
}
async function room(sub = COUNSEL, helperId = lawyer, observer = false) {
  const id = await matter();
  return { id, inviteId: await join(id, sub, helperId, observer) };
}
const entry = { date: "2026-12-01", with: "Mietgericht Beispielstadt", kind: "letter" as const, line: "Asked for the date of the hearing.", documentId: null };
const change = (id: string, sub: string, c: ContactChange) => changeContact(db, MASTER, id, sub, c);
const read = async (id: string, sub: string) => (await listContacts(db, MASTER, id, sub))!;

describe("contacts outside the room", () => {
  it("shows the client whom counsel wrote to, and keeps every earlier version", async () => {
    const { id } = await room();
    const contactId = randomUUID();
    expect(await change(id, COUNSEL, { action: "log", contactId, entry })).toBe("ok");
    expect(await change(id, COUNSEL, { action: "log", contactId, entry })).toBe("ok");
    expect(await change(id, COUNSEL, { action: "edit", contactId, entry: { ...entry, line: "Asked to move the hearing." } })).toBe("ok");
    const [seen, ...rest] = await read(id, CLIENT);
    expect(rest).toEqual([]);
    expect(seen).toMatchObject({
      id: contactId, mine: false, by: { role: "counsel", alias: expect.any(String) }, date: "2026-12-01", kind: "letter",
      shown: { with: entry.with, line: "Asked to move the hearing." }, earlier: [{ line: entry.line }], waiting: false,
    });
    expect(JSON.stringify(seen)).not.toContain(COUNSEL);

    // Nothing readable in the database, and no row can be rewritten.
    const rows = await db.select().from(roomContactLog).where(eq(roomContactLog.contactId, contactId));
    expect(rows).toHaveLength(2);
    expect(JSON.stringify(rows)).not.toMatch(/Mietgericht|hearing/);
    await expect(db.update(roomContactLog).set({ actor: CLIENT }).where(eq(roomContactLog.contactId, contactId))).rejects.toThrow();
  });

  it("hides an entry only with a reason the client reads, and what was hidden stays out of the answer", async () => {
    const { id } = await room();
    const contactId = randomUUID();
    await change(id, COUNSEL, { action: "log", contactId, entry });
    await change(id, COUNSEL, { action: "edit", contactId, entry: { ...entry, line: "Second wording." } });
    expect(await change(id, CLIENT, { action: "hide", contactId, text: "Not mine to hide" })).toBe("not_allowed");
    expect(await change(id, COUNSEL, { action: "hide", contactId, text: "The court asked us to keep this confidential." })).toBe("ok");

    const [forClient] = await read(id, CLIENT);
    expect(forClient).toMatchObject({ date: "2026-12-01", kind: "letter", hidden: { reason: "The court asked us to keep this confidential." }, earlier: [] });
    expect(JSON.stringify(forClient)).not.toMatch(/Mietgericht|hearing|Second wording/);
    expect((await read(id, COUNSEL))[0]).toMatchObject({ shown: { line: "Second wording." }, hidden: { reason: expect.any(String) } });

    // The client can still ask about it.
    expect(await change(id, CLIENT, { action: "ask", contactId, text: "When can I read it?" })).toBe("ok");
    expect((await read(id, COUNSEL))[0]).toMatchObject({ waiting: true, talk: [{ action: "ask", text: "When can I read it?", by: { role: "client" } }] });
    expect(await change(id, COUNSEL, { action: "answer", contactId, text: "After the hearing." })).toBe("ok");
    expect(await change(id, COUNSEL, { action: "show", contactId })).toBe("ok");
    const [after] = await read(id, CLIENT);
    expect(after).toMatchObject({ shown: { line: "Second wording." }, waiting: false });
    expect(after!.hidden).toBeUndefined();
    expect(after!.earlier).toHaveLength(1);
  });

  it("lets an advisor write but not hide, and an observer only read", async () => {
    const { id } = await room(ADVISOR, advisor);
    const contactId = randomUUID();
    expect(await change(id, ADVISOR, { action: "log", contactId, entry })).toBe("ok");
    expect(await change(id, ADVISOR, { action: "hide", contactId, text: "I would rather not say" })).toBe("not_allowed");

    const watched = await room(ADVISOR, advisor, true);
    expect(await change(watched.id, ADVISOR, { action: "log", contactId: randomUUID(), entry })).toBe("not_allowed");
    expect(await read(watched.id, ADVISOR)).toEqual([]);
  });

  it("lets nobody rewrite another person's entry, and refuses what has not happened or is not in this room", async () => {
    const { id } = await room();
    const own = randomUUID();
    expect(await change(id, CLIENT, { action: "log", contactId: own, entry: { ...entry, line: "I called the landlord." } })).toBe("ok");
    expect(await change(id, COUNSEL, { action: "edit", contactId: own, entry })).toBe("not_allowed");
    expect(await change(id, COUNSEL, { action: "log", contactId: own, entry })).toBe("not_allowed");
    expect(await change(id, COUNSEL, { action: "hide", contactId: own, text: "Not my entry" })).toBe("not_allowed");
    expect(await change(id, CLIENT, { action: "ask", contactId: own, text: "Asking myself" })).toBe("not_allowed");
    expect(await change(id, COUNSEL, { action: "log", contactId: randomUUID(), entry: { ...entry, date: "2999-01-01" } })).toBe("bad_request");

    const other = await matter();
    const elsewhere = await addDocument(db, (await openMatter(db, MASTER, other, CLIENT))!, { name: "letter.txt", mime: "text/plain", origin: "upload", text: "x", bySub: CLIENT });
    expect(await change(id, COUNSEL, { action: "log", contactId: randomUUID(), entry: { ...entry, documentId: elsewhere } })).toBe("bad_request");
    expect(await read(id, CLIENT)).toHaveLength(1);
  });

  it("gives a stranger and a removed member nothing, and leaves the client what was there", async () => {
    const { id, inviteId } = await room();
    const contactId = randomUUID();
    await change(id, COUNSEL, { action: "log", contactId, entry });
    expect(await listContacts(db, MASTER, id, STRANGER)).toBeUndefined();
    expect(await change(id, STRANGER, { action: "log", contactId: randomUUID(), entry })).toBe("not_found");
    expect(await removeRoomInvite(db, id, inviteId, CLIENT)).toBe(true);
    expect(await listContacts(db, MASTER, id, COUNSEL)).toBeUndefined();
    expect(await change(id, COUNSEL, { action: "hide", contactId, text: "Too late for this" })).toBe("not_found");
    expect((await read(id, CLIENT))[0]).toMatchObject({ shown: { line: entry.line }, by: { role: "counsel", alias: inviteId.slice(0, 8) } });
  });

  it("does not exist with the flag off, or before a room is shared", async () => {
    const id = await matter();
    expect(await listContacts(db, MASTER, id, CLIENT)).toBeUndefined();
    expect(await change(id, CLIENT, { action: "log", contactId: randomUUID(), entry })).toBe("not_found");
    const shared = await room();
    vi.stubEnv("CAUSIUS_CASE_SPACE", undefined);
    expect(await listContacts(db, MASTER, shared.id, CLIENT)).toBeUndefined();
    expect(await change(shared.id, CLIENT, { action: "log", contactId: randomUUID(), entry })).toBe("not_found");
  });
});
