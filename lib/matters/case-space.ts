import { randomUUID } from "node:crypto";
import { and, eq, gt, inArray, isNull, lte, ne, or, sql } from "drizzle-orm";
import { z } from "zod";
import type { Locale } from "../../i18n/routing";
import { matterSealer, openMatterKey, wrapMemberKey } from "../crypto";
import type { Db } from "../db";
import { credentials, engagements, events, helpers, matters, participants, roomAudit, roomInvites, turns, user } from "../db/schema";
import { badgeOf } from "../helpers/badges";
import { disclosureFor, Refused } from "../helpers/store";
import { caseSpaceEnabled, ROOM_RIGHTS, type InvitedRole } from "./room-policy";
import { appendMessage, asRoomRole, lockMatter, openMatter } from "./store";

const WEEK = 7 * 24 * 60 * 60 * 1000;
const CONSENT_VERSION = "shared-room-v1";
const openStatuses = ["pending", "accepted"] as const;
type Transaction = Parameters<Parameters<Db["transaction"]>[0]>[0];
type Query = Db | Transaction;
type Invite = typeof roomInvites.$inferSelect;

export type RoomBadge = { jurisdiction: string; date: string; badge: "checked" } | { badge: "stated" };
export type RoomMember = { alias: string; role: InvitedRole; badge: RoomBadge; legalName?: string };
export type RoomState = {
  inviteId?: string;
  pending: boolean;
  canInvite: boolean;
  shared: boolean;
  member?: RoomMember;
};

async function currentInvite(db: Query, matterId: string): Promise<Invite | undefined> {
  const [row] = await db.select().from(roomInvites)
    .where(and(eq(roomInvites.matterId, matterId), inArray(roomInvites.status, openStatuses)));
  return row;
}

async function registered(db: Query, helperId: string | null, now: Date): Promise<RoomBadge> {
  if (!helperId) return { badge: "stated" };
  const rows = await db.select().from(credentials).where(and(eq(credentials.helperId, helperId), eq(credentials.kind, "bar_admission")));
  const check = rows.find((row) => row.reviewedAt && badgeOf(row, now) === "checked");
  return check?.reviewedAt
    ? { badge: "checked", jurisdiction: check.jurisdiction, date: check.reviewedAt.toISOString() }
    : { badge: "stated" };
}

async function hasLegacySharing(db: Query, matterId: string): Promise<boolean> {
  const [active] = await db.select({ id: engagements.id }).from(engagements)
    .where(and(eq(engagements.matterId, matterId), inArray(engagements.status, ["accepted", "requested"]))).limit(1);
  const [guest] = await db.select({ sub: participants.sub }).from(participants)
    .where(and(eq(participants.matterId, matterId), ne(participants.role, "owner"))).limit(1);
  return Boolean(active || guest);
}

async function audit(db: Query, invite: Pick<Invite, "id" | "matterId">, actor: string, action: typeof roomAudit.$inferInsert.action, detail?: string) {
  await db.insert(roomAudit).values({ matterId: invite.matterId, inviteId: invite.id, actor, action, detail });
}

type Target = { email: string } | { helperId: string };
export async function inviteToRoom(
  db: Db, matterId: string, client: string,
  input: { target: Target; consent: boolean; locale: Locale; observer?: boolean }, now = new Date(),
): Promise<{ id: string; email: string } | null> {
  if (!caseSpaceEnabled() || !z.uuid().safeParse(matterId).success) return null;
  if (!input.consent) throw new Refused("consent_required");
  return db.transaction(async (tx) => {
    const matter = await lockMatter(tx, matterId);
    if (!matter || matter.ownerSub !== client || !ROOM_RIGHTS.client.invite) return null;
    const target = input.target;
    const [profile] = "helperId" in target
      ? await tx.select().from(helpers).where(and(eq(helpers.id, target.helperId), eq(helpers.status, "listed")))
      : [];
    if ("helperId" in target && !profile) throw new Refused("invite_unavailable");
    const address = "email" in target ? target.email.toLowerCase() : null;
    const [account] = await tx.select({ id: user.id, email: user.email }).from(user)
      .where(and(eq(user.emailVerified, true), profile ? eq(user.id, profile.sub) : sql`lower(${user.email}) = ${address}`));
    // An address with no account yet is invited all the same, and the answer is
    // the same: whether somebody has an account here is not for the client to learn.
    const email = account?.email ?? address;
    if (!email || account?.id === client) throw new Refused("invite_unavailable");
    const [known] = profile ? [profile] : account ? await tx.select().from(helpers).where(eq(helpers.sub, account.id)) : [];
    const bound = account ? { invitee: account.id, inviteeEmail: null } : { invitee: null, inviteeEmail: email };
    const badge = await registered(tx, known?.id ?? null, now);
    const role: InvitedRole = input.observer ? "observer" : badge.badge === "checked" ? "counsel" : "advisor";
    await tx.update(roomInvites).set({ status: "expired" })
      .where(and(eq(roomInvites.matterId, matterId), eq(roomInvites.status, "pending"), lte(roomInvites.expiresAt, now)));
    const existing = await currentInvite(tx, matterId);
    if (existing?.status === "pending" && existing.invitee === bound.invitee && existing.inviteeEmail === bound.inviteeEmail && existing.role === role)
      return { id: existing.id, email };
    if (existing || await hasLegacySharing(tx, matterId)) throw new Refused("room_full");
    const id = randomUUID();
    await tx.insert(roomInvites).values({ id, matterId, ...bound, helperId: known?.id, role, expiresAt: new Date(now.getTime() + WEEK) });
    await audit(tx, { id, matterId }, client, "invite", role);
    await audit(tx, { id, matterId }, client, "consent", `${CONSENT_VERSION}:${input.locale}`);
    return { id, email };
  });
}

async function pendingFor(db: Query, inviteId: string, sub: string, now: Date): Promise<Invite | undefined> {
  const [invite] = await db.select({ invite: roomInvites }).from(roomInvites)
    .innerJoin(user, and(eq(user.id, sub), eq(user.emailVerified, true)))
    .where(and(eq(roomInvites.id, inviteId),
      or(eq(roomInvites.invitee, sub), and(isNull(roomInvites.invitee), eq(roomInvites.inviteeEmail, sql`lower(${user.email})`))),
      eq(roomInvites.status, "pending"), gt(roomInvites.expiresAt, now)));
  return invite?.invite;
}

export async function previewRoomInvite(db: Db, inviteId: string, sub: string, now = new Date()) {
  if (!caseSpaceEnabled() || !z.uuid().safeParse(inviteId).success) return null;
  const invite = await pendingFor(db, inviteId, sub, now);
  if (!invite) return null;
  return { role: invite.role, badge: await registered(db, invite.helperId, now) };
}

export async function acceptRoomInvite(db: Db, master: Buffer, inviteId: string, sub: string, now = new Date()): Promise<string | null> {
  if (!caseSpaceEnabled() || !z.uuid().safeParse(inviteId).success) return null;
  const pending = await pendingFor(db, inviteId, sub, now);
  if (!pending) return null;
  return db.transaction(async (tx) => {
    const matter = await lockMatter(tx, pending.matterId);
    const invite = await pendingFor(tx, inviteId, sub, now);
    if (!invite || !matter || matter.ownerSub === sub) return null;
    const [consent] = await tx.select({ id: roomAudit.id }).from(roomAudit)
      .where(and(eq(roomAudit.inviteId, invite.id), eq(roomAudit.matterId, matter.id),
        eq(roomAudit.actor, matter.ownerSub), eq(roomAudit.action, "consent")));
    if (!consent) throw new Refused("consent_required");
    if (await hasLegacySharing(tx, matter.id)) throw new Refused("room_full");
    const [working] = await tx.select({ id: turns.id }).from(turns).where(and(
      eq(turns.matterId, matter.id), inArray(turns.status, ["queued", "running"]),
    )).limit(1);
    if (working) throw new Refused("room_busy");
    const badge = await registered(tx, invite.helperId, now);
    let disclosure: Awaited<ReturnType<typeof disclosureFor>> = null;
    if (invite.role === "counsel") {
      const [account] = await tx.select({ secured: user.twoFactorEnabled }).from(user).where(eq(user.id, sub));
      if (!account?.secured) throw new Refused("two_factor_required");
      if (badge.badge !== "checked" || !invite.helperId) throw new Refused("credentials_changed");
      disclosure = await disclosureFor(tx as unknown as Db, master, invite.helperId, now);
      if (!disclosure) throw new Refused("credentials_changed");
    }
    const key = openMatterKey(master, matter.sealedKey, matter.id);
    const sealer = matterSealer(key, matter.id);
    let engagementId: string | undefined;
    if (invite.helperId) {
      engagementId = randomUUID();
      await tx.insert(engagements).values({
        id: engagementId, matterId: matter.id, helperId: invite.helperId, status: "accepted", sees: "full",
        sealedRequest: sealer.seal("request", { title: "", area: "", message: "", jurisdiction: null }),
        sealedDisclosure: disclosure ? sealer.seal("disclosure", disclosure) : null, decidedAt: now,
      });
    }
    // A stable local pseudonym distinguishes replacements and historical posts.
    const alias = invite.id.slice(0, 8);
    await tx.insert(participants).values({
      matterId: matter.id, sub, role: invite.role, alias, sees: "full",
      sealedMemberKey: wrapMemberKey(master, key, matter.id, sub),
    });
    await tx.update(matters).set({ roomShared: true, updatedAt: now }).where(eq(matters.id, matter.id));
    await tx.update(roomInvites).set({ status: "accepted", invitee: sub, inviteeEmail: null, engagementId }).where(eq(roomInvites.id, invite.id));
    await audit(tx, invite, sub, "accept");
    await audit(tx, invite, matter.ownerSub, "role_change", invite.role);
    return matter.id;
  });
}

export async function removeRoomInvite(db: Db, matterId: string, inviteId: string, client: string, now = new Date()): Promise<boolean> {
  if (!caseSpaceEnabled() || !z.uuid().safeParse(matterId).success || !z.uuid().safeParse(inviteId).success) return false;
  return db.transaction(async (tx) => {
    const matter = await lockMatter(tx, matterId);
    const invite = await currentInvite(tx, matterId);
    if (!matter || matter.ownerSub !== client || !invite || invite.id !== inviteId || invite.invitee === client) return false;
    if (invite.invitee) {
      await tx.delete(participants).where(and(
        eq(participants.matterId, matterId), eq(participants.sub, invite.invitee), ne(participants.role, "owner"),
      ));
    }
    if (invite.engagementId) {
      await tx.update(engagements).set({ status: "ended", decidedAt: now }).where(eq(engagements.id, invite.engagementId));
    }
    await tx.update(roomInvites).set({ status: "removed" }).where(eq(roomInvites.id, invite.id));
    await audit(tx, invite, client, "remove");
    if (invite.status === "accepted") await audit(tx, invite, client, "role_change", "removed");
    return true;
  });
}

/** Read the room roster only after the caller has opened the matter. */
export async function roomState(db: Db, master: Buffer, id: string, sub: string, now = new Date()): Promise<RoomState | undefined> {
  if (!caseSpaceEnabled()) return undefined;
  const opened = await openMatter(db, master, id, sub);
  if (!opened) return undefined;
  const client = opened.role === "owner";
  const row = await currentInvite(db, id);
  const invite = row?.status === "pending" && row.expiresAt <= now ? undefined : row;
  let member: RoomMember | undefined;
  if (invite?.status === "accepted" && invite.invitee) {
    const [p] = await db.select({ alias: participants.alias }).from(participants)
      .where(and(eq(participants.matterId, id), eq(participants.sub, invite.invitee)));
    if (p) {
      const badge = await registered(db, invite.helperId, now);
      member = { alias: p.alias, role: invite.role, badge };
      if (client && invite.engagementId) {
        const [engagement] = await db.select({ disclosure: engagements.sealedDisclosure }).from(engagements)
          .where(eq(engagements.id, invite.engagementId));
        if (engagement?.disclosure) member.legalName = opened.sealer.open<{ legalName: string }>("disclosure", engagement.disclosure).legalName;
      }
    }
  }
  return {
    ...(client && invite ? { inviteId: invite.id } : {}),
    pending: client && invite?.status === "pending",
    canInvite: client && !invite && !await hasLegacySharing(db, id),
    shared: Boolean(opened.sharedRoom),
    member,
  };
}

/** Shared-room messages stay inside the sealed thread while provider contracts are pending. */
export async function postRoomMessage(db: Db, master: Buffer, matterId: string, sub: string, text: string, requestId?: string) {
  if (!caseSpaceEnabled() || !z.uuid().safeParse(matterId).success) return "legacy";
  return db.transaction(async (tx) => {
    const matter = await lockMatter(tx, matterId);
    if (!matter?.roomShared) return "legacy";
    const dbTx = tx as unknown as Db;
    const m = await openMatter(dbTx, master, matterId, sub);
    if (!m) return "not_found";
    if (!ROOM_RIGHTS[asRoomRole(m.role)].write) return "not_allowed";
    const dedupe = requestId ? `room-message:${sub}:${requestId}` : null;
    if (dedupe) {
      const [prior] = await tx.select({ id: events.id }).from(events).where(and(
        eq(events.matterId, matterId), eq(events.dedupeKey, dedupe),
      ));
      if (prior) return "posted";
    }
    const message = await appendMessage(dbTx, m, { actor: sub, role: "user", text, dedupeKey: dedupe ?? undefined });
    return message ? "posted" : "not_allowed";
  });
}
