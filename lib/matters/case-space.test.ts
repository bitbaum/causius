import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import type { Db } from "../db";
import { helpers, participants, roomAudit, roomInvites, user } from "../db/schema";
import { openMemberKey } from "../crypto";
import { MASTER, testDb } from "../test/db";
import { scriptedModel } from "../test/scripted";
import { runTurn } from "./agent";
import { acceptRoomInvite, inviteToRoom, postRoomMessage, previewRoomInvite, removeRoomInvite, roomState } from "./case-space";
import { ROOM_RIGHTS } from "./room-policy";
import { createMatter, decideApproval, deleteMatter, listMatters, loadMatter, openMatter, requestApproval } from "./store";

const client = "room-client";
const advisor = "room-advisor";
const stranger = "room-stranger";
const now = new Date();
const consent = { consent: true, locale: "en" as const };
let db: Db;
let close: () => Promise<void>;
let profile: string;

beforeAll(async () => {
  ({ db, close } = await testDb());
  await db.insert(user).values([client, advisor, stranger].map((id) => ({
    id, name: "Fixture account", email: `${id}@example.invalid`, emailVerified: true,
  })));
  profile = randomUUID();
  await db.insert(helpers).values({ id: profile, sub: advisor, name: "Fixture provider", kind: "advisor", status: "listed" });
});
afterEach(() => vi.unstubAllEnvs());
afterAll(() => close());

function create() {
  return createMatter(db, MASTER, {
    ownerSub: client,
    core: { title: "Invoice review", summary: "", area: "", facts: [], hide: [] },
  });
}

describe("flagged dispute room", () => {
  it("keeps the existing agent thread, binds a marketplace invite and immediately revokes the grant", async () => {
    vi.stubEnv("CAUSIUS_CASE_SPACE", "1");
    const id = await create();
    const model = scriptedModel([{ text: "I can help review the invoice." }]);
    expect(await runTurn({ db, master: MASTER, matterId: id, sub: client, text: "I received an invoice.",
      env: { GROQ_API_KEY: "fixture" }, fetchImpl: model.impl })).toMatchObject({ ok: true });
    expect(await roomState(db, MASTER, id, client)).toMatchObject({ canInvite: true, shared: false });
    expect(await loadMatter(db, MASTER, id, stranger)).toBeNull();

    const invitation = (await inviteToRoom(db, id, client, { ...consent, target: { helperId: profile } }, now))!;
    expect(invitation.email).toBe(`${advisor}@example.invalid`);
    expect(await previewRoomInvite(db, invitation.id, stranger, now)).toBeNull();
    expect(await acceptRoomInvite(db, MASTER, invitation.id, stranger, now)).toBeNull();
    expect(await previewRoomInvite(db, invitation.id, advisor, now)).toEqual({ role: "advisor", badge: { badge: "stated" } });
    expect(await loadMatter(db, MASTER, id, advisor)).toBeNull();
    expect(await acceptRoomInvite(db, MASTER, invitation.id, advisor, now)).toBe(id);
    expect(await acceptRoomInvite(db, MASTER, invitation.id, advisor, now)).toBeNull();

    const [grant] = await db.select().from(participants).where(eq(participants.sub, advisor));
    expect(grant?.sealedMemberKey).toMatch(/^v1\./);
    expect(() => openMemberKey(MASTER, grant!.sealedMemberKey!, id, stranger)).toThrow();
    expect(await postRoomMessage(db, MASTER, id, advisor, "I reviewed the invoice.", "retry-key")).toBe("posted");
    expect(await postRoomMessage(db, MASTER, id, advisor, "I reviewed the invoice.", "retry-key")).toBe("posted");
    const view = (await loadMatter(db, MASTER, id, client))!;
    expect(view.events.filter((e) => e.kind === "message" && e.text === "I reviewed the invoice.")).toHaveLength(1);
    expect(view.events).toContainEqual(expect.objectContaining({ text: "I can help review the invoice.", role: "assistant" }));
    expect(await roomState(db, MASTER, id, client)).toMatchObject({
      member: { alias: grant?.alias, role: "advisor", badge: { badge: "stated" } },
    });
    expect(await runTurn({ db, master: MASTER, matterId: id, sub: client, text: "Read this",
      env: { GROQ_API_KEY: "fixture" }, fetchImpl: model.impl })).toEqual({ ok: false, error: "not_allowed" });
    expect(model.seen).toHaveLength(1);

    const openedClient = (await openMatter(db, MASTER, id, client))!;
    const openedAdvisor = (await openMatter(db, MASTER, id, advisor))!;
    const approval = await requestApproval(db, openedClient, { action: "send", summary: "Review a reply" });
    await expect(decideApproval(db, openedAdvisor, approval, "approved", advisor)).rejects.toThrow();
    expect(await decideApproval(db, openedClient, approval, "approved", client)).toBe(true);
    expect(await inviteToRoom(db, id, advisor, { ...consent, target: { email: `${stranger}@example.invalid` } })).toBeNull();
    expect(await removeRoomInvite(db, id, invitation.id, advisor)).toBe(false);
    expect(await removeRoomInvite(db, id, invitation.id, client)).toBe(true);
    expect(await loadMatter(db, MASTER, id, advisor)).toBeNull();
    expect(await postRoomMessage(db, MASTER, id, advisor, "No access")).toBe("not_found");
    expect(await listMatters(db, MASTER, advisor)).toEqual([]);
    await expect(deleteMatter(db, openedClient)).rejects.toThrow();

    const audit = await db.select().from(roomAudit).where(eq(roomAudit.inviteId, invitation.id)).orderBy(roomAudit.id);
    expect(audit.map((e) => e.action)).toEqual(["invite", "consent", "accept", "role_change", "remove", "role_change"]);
    expect(audit[1]).toMatchObject({ actor: client, detail: "shared-room-v1:en" });
    await expect(db.delete(roomAudit).where(eq(roomAudit.inviteId, invitation.id))).rejects.toThrow();
  });

  it("records explicit consent, enforces one invitation and gives an observer read-only access", async () => {
    vi.stubEnv("CAUSIUS_CASE_SPACE", "1");
    const id = await create();
    const target = { email: `${stranger}@example.invalid` };
    await expect(inviteToRoom(db, id, client, { target, consent: false, locale: "en" })).rejects.toMatchObject({ code: "consent_required" });
    const invented = randomUUID();
    await db.insert(roomInvites).values({ id: invented, matterId: id, invitee: stranger, role: "advisor", expiresAt: new Date(Date.now() + 60_000) });
    await expect(acceptRoomInvite(db, MASTER, invented, stranger)).rejects.toMatchObject({ code: "consent_required" });
    expect(await removeRoomInvite(db, id, invented, client)).toBe(true);
    const invite = (await inviteToRoom(db, id, client, { ...consent, target, observer: true }))!;
    await expect(inviteToRoom(db, id, client, { ...consent, target: { helperId: profile } })).rejects.toMatchObject({ code: "room_full" });
    expect(await acceptRoomInvite(db, MASTER, invite.id, stranger)).toBe(id);
    expect(await loadMatter(db, MASTER, id, stranger)).toMatchObject({ role: "observer" });
    expect(await postRoomMessage(db, MASTER, id, stranger, "Cannot write")).toBe("not_allowed");
  });

  it("leaves ordinary matters unchanged with the flag off", async () => {
    vi.stubEnv("CAUSIUS_CASE_SPACE", undefined);
    const id = await create();
    expect(await roomState(db, MASTER, id, client)).toBeUndefined();
    expect(await inviteToRoom(db, id, client, { ...consent, target: { helperId: profile } })).toBeNull();
    expect(await postRoomMessage(db, MASTER, id, client, "Normal turn")).toBe("legacy");
    expect(await loadMatter(db, MASTER, id, client)).toMatchObject({ role: "owner" });
  });

  it("keeps outward approvals with the client in slice one", () => {
    expect(ROOM_RIGHTS).toEqual({
      client: { read: true, write: true, invite: true, approve: true },
      counsel: { read: true, write: true, invite: false, approve: false },
      advisor: { read: true, write: true, invite: false, approve: false },
      observer: { read: true, write: false, invite: false, approve: false },
    });
  });
});
