import { createHash, randomBytes, randomUUID, timingSafeEqual } from "node:crypto";
import type { Env } from "@bitbaum/ai-kit";
import { and, eq, isNull } from "drizzle-orm";
import { z } from "zod";
import { locales } from "../i18n/routing";
import { matterSealer, newMatterKey, openMatterKey } from "./crypto";
import type { Db } from "./db";
import { settlementRooms } from "./db/schema";
import { applyRedactions, assignTokens, findPersonalData, mapStrings, restore } from "./redact";
import {
  analyzeSettlement,
  MAX_CONTRACT_CHARS,
  MAX_SIDE_CHARS,
  type SettlementAnalysis,
  type SettlementError,
} from "./settlement";

/**
 * Two-party sealed settlement rooms.
 *
 * Security model:
 * - Party A and Party B each hold a distinct 32-byte capability token sent via
 *   `X-Settlement-Token` (and kept in URL fragments `#token=...`, never query
 *   strings, so tokens stay out of server logs and Referer headers).
 * - Whoever creates the room gets Party A's token and an INVITE for Party B
 *   (`#invite=...`), never Party B's token. The invite reads nothing: it can only
 *   be claimed, once (`claimPartyBInvite`). The claim mints Party B's token,
 *   returns it to the claimer alone and overwrites the invite's hash.
 * - Rooms from before the claim step gave Party A a working Party B link. Where
 *   Party B has not written anything yet, that link is treated as an invite;
 *   where they have, it opens nothing, because we cannot tell who holds it.
 * - Only SHA-256 hex hashes of tokens are stored in Postgres.
 * - Every content field is encrypted at rest under a per-room AES-256-GCM key
 *   with field-specific AAD (`roomId:shared`, `roomId:party_a`, `roomId:party_b`,
 *   `roomId:analysis`).
 * - Party A's raw private submission is NEVER returned to Party B, and Party B's
 *   raw private submission is NEVER returned to Party A.
 * - Before calling the AI model, server-side redaction (`lib/redact.ts`) masks
 *   personal details across the combined text and restores them locally before
 *   sealing the analysis.
 * - Acceptance is double-blind: each party sees only their own decision until
 *   both accept the same option (`settled`) or either declines (`declined`).
 */

export type RoomRole = "a" | "b";
export type RoomStatus = "waiting_b" | "ready" | "proposed" | "settled" | "declined";
export type PartyDecision = "pending" | "accepted" | "declined";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface RoomShared {
  title: string;
  jurisdiction: string;
  contract: string;
  partyALabel: string;
  partyBLabel: string;
}

export interface PartySubmission {
  facts: string;
  submittedAt: string;
}

export interface RoomView {
  id: string;
  role: RoomRole;
  status: RoomStatus;
  shared: RoomShared;
  myFacts: string | null;
  mySubmittedAt: string | null;
  otherSubmitted: boolean;
  analysis: SettlementAnalysis | null;
  myDecision: PartyDecision;
  myOptionId: string | null;
  otherDecided: boolean;
  /** An older room whose Party B link was shared with Party A, so it no longer opens. */
  otherLockedOut: boolean;
  /** Set when both accepted different options so either side can align. */
  decisionMismatch: boolean;
  /** Set only once both parties accept the exact same option. */
  agreedOptionId: string | null;
  createdAt: string;
  updatedAt: string;
}

export const CreateRoomSchema = z.object({
  title: z.string().trim().min(2, "empty").max(140),
  jurisdiction: z.string().trim().min(2).max(120).default("International commercial (CISG / UNCITRAL)"),
  contract: z.string().max(MAX_CONTRACT_CHARS).optional().default(""),
  partyALabel: z.string().trim().min(1).max(60).optional().default("Party A"),
  partyBLabel: z.string().trim().min(1).max(60).optional().default("Party B"),
  partyAFacts: z.string().trim().min(10, "empty").max(MAX_SIDE_CHARS),
});

export type CreateRoomInput = z.output<typeof CreateRoomSchema>;

export const SubmitPartySchema = z.object({
  facts: z.string().trim().min(10, "empty").max(MAX_SIDE_CHARS),
});

export const RunRoomSchema = z.object({
  locale: z.enum(locales).catch("en").default("en"),
  byok: z.unknown().optional(),
});

export const DecideRoomSchema = z.discriminatedUnion("decision", [
  z.object({
    decision: z.literal("accepted"),
    optionId: z.string().trim().min(1).max(40),
  }),
  z.object({
    decision: z.literal("declined"),
  }),
]);

export type DecideRoomInput = z.output<typeof DecideRoomSchema>;

export function hashToken(token: string): string {
  return createHash("sha256").update(token, "utf8").digest("hex");
}

function sameHash(aHex: string, bHex: string): boolean {
  const a = Buffer.from(aHex, "hex");
  const b = Buffer.from(bHex, "hex");
  return a.length === b.length && timingSafeEqual(a, b);
}

function newToken(): string {
  return randomBytes(32).toString("base64url");
}

function resolveRole(
  row: { partyATokenHash: string; partyBTokenHash: string; partyBClaimedAt: Date | null },
  token: string | null | undefined,
): RoomRole | null {
  const trimmed = token?.trim();
  if (!trimmed || trimmed.length < 16) return null;
  const digest = hashToken(trimmed);
  if (sameHash(digest, row.partyATokenHash)) return "a";
  // Unclaimed, the hash is the invite's, which Party A also holds: it is nobody's token.
  if (row.partyBClaimedAt && sameHash(digest, row.partyBTokenHash)) return "b";
  return null;
}

function buildView(
  row: typeof settlementRooms.$inferSelect,
  role: RoomRole,
  master: Buffer,
): RoomView {
  const key = openMatterKey(master, row.sealedKey, row.id);
  const sealer = matterSealer(key, row.id);
  const shared = sealer.open<RoomShared>("shared", row.sealedShared);
  const mySealed = role === "a" ? row.sealedPartyA : row.sealedPartyB;
  const mySub = mySealed ? sealer.open<PartySubmission>(role === "a" ? "party_a" : "party_b", mySealed) : null;
  const otherSubmitted = role === "a" ? Boolean(row.sealedPartyB) : Boolean(row.sealedPartyA);
  const analysis = row.sealedAnalysis
    ? sealer.open<SettlementAnalysis>("analysis", row.sealedAnalysis)
    : null;

  const myDecision = role === "a" ? row.partyADecision : row.partyBDecision;
  const myOptionId = role === "a" ? row.partyAOptionId : row.partyBOptionId;
  const otherDecision = role === "a" ? row.partyBDecision : row.partyADecision;
  const otherOptionId = role === "a" ? row.partyBOptionId : row.partyAOptionId;

  const bothAccepted = row.partyADecision === "accepted" && row.partyBDecision === "accepted";
  const sameOption = Boolean(bothAccepted && row.partyAOptionId && row.partyAOptionId === row.partyBOptionId);
  const decisionMismatch = Boolean(bothAccepted && row.partyAOptionId && otherOptionId && !sameOption);

  return {
    id: row.id,
    role,
    status: row.status,
    shared,
    myFacts: mySub?.facts ?? null,
    mySubmittedAt: mySub?.submittedAt ?? null,
    otherSubmitted,
    analysis,
    myDecision,
    myOptionId,
    otherDecided: otherDecision !== "pending",
    otherLockedOut: role === "a" && Boolean(row.sealedPartyB) && !row.partyBClaimedAt,
    decisionMismatch,
    agreedOptionId: sameOption ? row.partyAOptionId : null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export async function createSettlementRoom(
  db: Db,
  master: Buffer,
  input: CreateRoomInput,
): Promise<{ id: string; partyAToken: string; partyBInvite: string; room: RoomView }> {
  const id = randomUUID();
  const { key, sealed: sealedKey } = newMatterKey(master, id);
  const sealer = matterSealer(key, id);
  const partyAToken = newToken();
  const partyBInvite = newToken();
  const now = new Date();

  const shared: RoomShared = {
    title: input.title,
    jurisdiction: input.jurisdiction,
    contract: input.contract,
    partyALabel: input.partyALabel,
    partyBLabel: input.partyBLabel,
  };
  const partyA: PartySubmission = {
    facts: input.partyAFacts,
    submittedAt: now.toISOString(),
  };

  const [row] = await db
    .insert(settlementRooms)
    .values({
      id,
      sealedKey,
      partyATokenHash: hashToken(partyAToken),
      partyBTokenHash: hashToken(partyBInvite),
      partyBClaimedAt: null,
      status: "waiting_b",
      sealedShared: sealer.seal("shared", shared),
      sealedPartyA: sealer.seal("party_a", partyA),
      sealedPartyB: null,
      sealedAnalysis: null,
      partyADecision: "pending",
      partyAOptionId: null,
      partyBDecision: "pending",
      partyBOptionId: null,
      createdAt: now,
      updatedAt: now,
    })
    .returning();

  return {
    id,
    partyAToken,
    partyBInvite,
    room: buildView(row!, "a", master),
  };
}

/**
 * Exchanges the invite for Party B's own token, once.
 *
 * One conditional UPDATE does all of it, so two people opening the invite at the
 * same moment cannot both win: the second finds the hash already replaced.
 * Null covers a wrong, used or withdrawn invite alike.
 */
export async function claimPartyBInvite(
  db: Db,
  master: Buffer,
  id: string,
  invite: string | null | undefined,
): Promise<{ partyBToken: string; room: RoomView } | null> {
  const trimmed = invite?.trim();
  if (!UUID_RE.test(id) || !trimmed || trimmed.length < 16) return null;
  const partyBToken = newToken();
  const now = new Date();
  const [row] = await db
    .update(settlementRooms)
    .set({ partyBTokenHash: hashToken(partyBToken), partyBClaimedAt: now, updatedAt: now })
    .where(
      and(
        eq(settlementRooms.id, id),
        eq(settlementRooms.partyBTokenHash, hashToken(trimmed)),
        isNull(settlementRooms.partyBClaimedAt),
        // An older room where Party B already wrote: Party A holds this link too.
        isNull(settlementRooms.sealedPartyB),
      ),
    )
    .returning();
  return row ? { partyBToken, room: buildView(row, "b", master) } : null;
}

async function loadAuthenticatedRow(
  db: Db,
  id: string,
  token: string | null | undefined,
): Promise<{ row: typeof settlementRooms.$inferSelect; role: RoomRole } | null> {
  if (!UUID_RE.test(id)) return null;
  const [row] = await db.select().from(settlementRooms).where(eq(settlementRooms.id, id)).limit(1);
  if (!row) return null;
  const role = resolveRole(row, token);
  if (!role) return null;
  return { row, role };
}

export async function readSettlementRoom(
  db: Db,
  master: Buffer,
  id: string,
  token: string | null | undefined,
): Promise<RoomView | null> {
  const auth = await loadAuthenticatedRow(db, id, token);
  if (!auth) return null;
  return buildView(auth.row, auth.role, master);
}

export async function submitPartyFacts(
  db: Db,
  master: Buffer,
  id: string,
  token: string | null | undefined,
  facts: string,
): Promise<{ ok: true; room: RoomView } | { ok: false; error: "not_found" | "already_proposed" }> {
  const auth = await loadAuthenticatedRow(db, id, token);
  if (!auth) return { ok: false, error: "not_found" };
  const { row, role } = auth;
  if (row.status === "proposed" || row.status === "settled" || row.status === "declined") {
    return { ok: false, error: "already_proposed" };
  }

  const key = openMatterKey(master, row.sealedKey, row.id);
  const sealer = matterSealer(key, row.id);
  const now = new Date();
  const submission: PartySubmission = { facts, submittedAt: now.toISOString() };
  const nextStatus: RoomStatus = role === "b" || row.sealedPartyB ? "ready" : "waiting_b";

  const [updated] = await db
    .update(settlementRooms)
    .set(
      role === "a"
        ? { sealedPartyA: sealer.seal("party_a", submission), status: nextStatus, updatedAt: now }
        : { sealedPartyB: sealer.seal("party_b", submission), status: "ready", updatedAt: now },
    )
    .where(eq(settlementRooms.id, row.id))
    .returning();

  return { ok: true, room: buildView(updated!, role, master) };
}

export async function runRoomSettlement(
  db: Db,
  master: Buffer,
  id: string,
  token: string | null | undefined,
  options: {
    locale: (typeof locales)[number];
    byok?: unknown;
    env: Env;
    signal?: AbortSignal;
    fetchImpl?: typeof fetch;
  },
): Promise<
  | { ok: true; room: RoomView; servedBy: string; ownModel: boolean }
  | { ok: false; error: "not_found" | "waiting_other_party" | SettlementError }
> {
  const auth = await loadAuthenticatedRow(db, id, token);
  if (!auth) return { ok: false, error: "not_found" };
  const { row, role } = auth;
  if (!row.sealedPartyB) return { ok: false, error: "waiting_other_party" };

  const key = openMatterKey(master, row.sealedKey, row.id);
  const sealer = matterSealer(key, row.id);
  const shared = sealer.open<RoomShared>("shared", row.sealedShared);
  const partyA = sealer.open<PartySubmission>("party_a", row.sealedPartyA);
  const partyB = sealer.open<PartySubmission>("party_b", row.sealedPartyB);

  // Server-side PII redaction across both parties + contract before calling the model.
  const combined = [
    shared.title,
    shared.contract,
    shared.partyALabel,
    partyA.facts,
    shared.partyBLabel,
    partyB.facts,
  ].join("\n");
  const redactions = assignTokens(findPersonalData(combined));

  const outcome = await analyzeSettlement(
    {
      title: applyRedactions(shared.title, redactions),
      jurisdiction: shared.jurisdiction,
      contract: applyRedactions(shared.contract, redactions),
      partyALabel: applyRedactions(shared.partyALabel, redactions),
      partyAFacts: applyRedactions(partyA.facts, redactions),
      partyBLabel: applyRedactions(shared.partyBLabel, redactions),
      partyBFacts: applyRedactions(partyB.facts, redactions),
      locale: options.locale,
      byok: options.byok,
    },
    { env: options.env, signal: options.signal, fetchImpl: options.fetchImpl },
  );

  if (!outcome.ok) return outcome;

  const restored = redactions.length
    ? mapStrings(outcome.settlement, (s) => restore(s, redactions))
    : outcome.settlement;

  const now = new Date();
  const [updated] = await db
    .update(settlementRooms)
    .set({
      sealedAnalysis: sealer.seal("analysis", restored),
      status: "proposed",
      partyADecision: "pending",
      partyAOptionId: null,
      partyBDecision: "pending",
      partyBOptionId: null,
      updatedAt: now,
    })
    .where(eq(settlementRooms.id, row.id))
    .returning();

  return {
    ok: true,
    room: buildView(updated!, role, master),
    servedBy: outcome.servedBy,
    ownModel: outcome.ownModel,
  };
}

export async function decideSettlementRoom(
  db: Db,
  master: Buffer,
  id: string,
  token: string | null | undefined,
  input: DecideRoomInput,
): Promise<
  | { ok: true; room: RoomView }
  | { ok: false; error: "not_found" | "not_proposed" | "invalid_option" }
> {
  const auth = await loadAuthenticatedRow(db, id, token);
  if (!auth) return { ok: false, error: "not_found" };
  const { row, role } = auth;
  if (!row.sealedAnalysis || (row.status !== "proposed" && row.status !== "settled" && row.status !== "declined")) {
    return { ok: false, error: "not_proposed" };
  }

  const key = openMatterKey(master, row.sealedKey, row.id);
  const sealer = matterSealer(key, row.id);
  const analysis = sealer.open<SettlementAnalysis>("analysis", row.sealedAnalysis);

  if (input.decision === "accepted") {
    const valid = analysis.options.some((o) => o.id === input.optionId);
    if (!valid) return { ok: false, error: "invalid_option" };
  }

  const nextA = role === "a" ? input.decision : row.partyADecision;
  const nextAOpt = role === "a" ? (input.decision === "accepted" ? input.optionId : null) : row.partyAOptionId;
  const nextB = role === "b" ? input.decision : row.partyBDecision;
  const nextBOpt = role === "b" ? (input.decision === "accepted" ? input.optionId : null) : row.partyBOptionId;

  let nextStatus: RoomStatus = "proposed";
  if (nextA === "declined" || nextB === "declined") {
    nextStatus = "declined";
  } else if (nextA === "accepted" && nextB === "accepted" && nextAOpt && nextAOpt === nextBOpt) {
    nextStatus = "settled";
  }

  const [updated] = await db
    .update(settlementRooms)
    .set({
      partyADecision: nextA,
      partyAOptionId: nextAOpt,
      partyBDecision: nextB,
      partyBOptionId: nextBOpt,
      status: nextStatus,
      updatedAt: new Date(),
    })
    .where(eq(settlementRooms.id, row.id))
    .returning();

  return { ok: true, room: buildView(updated!, role, master) };
}
