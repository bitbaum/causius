import { randomUUID } from "node:crypto";
import { and, asc, desc, eq, inArray } from "drizzle-orm";
import { z } from "zod";
import { matterSealer, newMatterKey, openMatterKey } from "../crypto";
import type { Db } from "../db";
import { credentials, helpers } from "../db/schema";
import { JURISDICTION } from "../matters/store";
import {
  CREDENTIAL_KINDS,
  HELPER_AREAS,
  HELPER_KINDS,
  HELPER_LANGUAGES,
  isRegisterChecked,
  REGISTER_CHECKED_KINDS,
  type CredentialKind,
  type HelperKind,
} from "../professions";
import { issueAttestation } from "./attest";
import { badgeOf, kindLabel, type CredentialBadge, type KindLabel, type PublicCredential } from "./badges";

/**
 * Helpers, what they state about themselves, and what Causius checked. Same shape as the matter store:
 * every entry point takes the caller's `sub` and decides from it, so a route
 * cannot forget who is asking.
 *
 * Anyone may list, with whatever credentials they have. Each credential is
 * shown with one of two badges (lib/helpers/badges.ts): checked against the
 * register, or as stated by the provider. Only a bar admission can be checked
 * today, because that is the register a reviewer reads.
 *
 * A profile is public by design and stored plain. The evidence behind a
 * credential (a lawyer's legal name and register number) is sealed under the
 * credential's own key, opened only for a reviewer deciding it and, once
 * verified, for the lawyer handing it to a client they chose.
 */

export class Refused extends Error {
  constructor(readonly code: string) {
    super(code);
  }
}

const https = z.url({ protocol: /^https$/ }).max(500);

export const HelperInput = z.object({
  kind: z.enum(HELPER_KINDS),
  name: z.string().trim().min(2).max(80),
  headline: z.string().trim().max(160).default(""),
  bio: z.string().trim().max(2000).default(""),
  jurisdictions: z.array(z.string().trim().toUpperCase().regex(JURISDICTION)).max(20).default([]),
  areas: z.array(z.enum(HELPER_AREAS)).max(HELPER_AREAS.length).default([]),
  languages: z.array(z.enum(HELPER_LANGUAGES)).max(HELPER_LANGUAGES.length).default([]),
  serviceUrl: https.nullable().default(null),
  status: z.enum(["draft", "listed", "paused"]).default("draft"),
});
export type HelperInput = z.input<typeof HelperInput>;

export const CredentialInput = z.object({
  jurisdiction: z.string().trim().toUpperCase().regex(JURISDICTION),
  legalName: z.string().trim().min(2).max(120),
  registerNumber: z.string().trim().min(1).max(80),
  /** Where a reviewer can read the admission in the public register. */
  registerUrl: https,
  note: z.string().trim().max(1000).default(""),
});
export type CredentialInput = z.input<typeof CredentialInput>;

/**
 * A credential the provider states and nobody checks: what it is and where it
 * is from. No evidence is taken, because none would be read. It is shown as
 * "As stated by the provider" and can never become "checked".
 */
export const StatedCredentialInput = z.object({
  kind: z.enum(CREDENTIAL_KINDS).exclude(["bar_admission"]),
  jurisdiction: z.string().trim().toUpperCase().regex(JURISDICTION),
});
export type StatedCredentialInput = z.input<typeof StatedCredentialInput>;

export interface Evidence {
  legalName: string;
  registerNumber: string;
  registerUrl: string;
  note: string;
}

export interface PublicAttestation {
  credentialId: string;
  jurisdiction: string;
  token: string;
  verifiedAt: string;
  expiresAt: string;
}

export interface PublicHelper {
  id: string;
  kind: HelperKind;
  name: string;
  headline: string;
  bio: string;
  /** Where they say they help. Not a statement about admission: that is `credentials`. */
  jurisdictions: string[];
  areas: string[];
  languages: string[];
  serviceUrl: string | null;
  /** Every credential shown, each with exactly one badge. Rejected and withdrawn ones are absent. */
  credentials: PublicCredential[];
  /** The signed statements behind the "checked" badges, for anyone to verify. */
  attestations: PublicAttestation[];
}

export interface OwnCredential {
  id: string;
  kind: CredentialKind;
  jurisdiction: string;
  /** What the public is shown for it now; null when it is not shown. */
  badge: CredentialBadge | null;
  status: "pending" | "verified" | "rejected" | "revoked";
  reviewNote: string | null;
  submittedAt: string;
  expiresAt: string | null;
}

/** The provider's own view: every credential with its review state, shown or not. */
export interface OwnHelper extends Omit<PublicHelper, "credentials"> {
  status: "draft" | "listed" | "paused";
  /** What the person typed. Kept beside `jurisdictions` for the form. */
  declaredJurisdictions: string[];
  /** Whether the directory shows them now, and if not, why. Never a credential: anyone may list. */
  visible: boolean;
  waitingFor: "listing" | "language" | null;
  credentials: OwnCredential[];
}

type HelperRow = typeof helpers.$inferSelect;
type CredentialRow = typeof credentials.$inferSelect;

const iso = (d: Date | string) => (d instanceof Date ? d.toISOString() : d);

/** Only what earns the "checked" badge has an attestation to show: one rule, in badges.ts. */
function validAttestations(rows: CredentialRow[], now: Date): PublicAttestation[] {
  return rows
    .filter((c) => badgeOf(c, now) === "checked")
    .map((c) => ({
      credentialId: c.id,
      jurisdiction: c.jurisdiction,
      token: c.token!,
      verifiedAt: iso(c.reviewedAt!),
      expiresAt: iso(c.expiresAt!),
    }));
}

function toPublic(h: HelperRow, creds: CredentialRow[], now: Date): PublicHelper {
  const attestations = validAttestations(creds, now);
  return {
    id: h.id,
    kind: h.kind,
    name: h.name,
    headline: h.headline,
    bio: h.bio,
    jurisdictions: h.jurisdictions,
    areas: h.areas,
    languages: h.languages,
    serviceUrl: h.serviceUrl,
    credentials: creds.flatMap((c) => {
      const badge = badgeOf(c, now);
      return badge ? [{ id: c.id, kind: c.kind, jurisdiction: c.jurisdiction, badge }] : [];
    }),
    attestations,
  };
}

/** Why a profile the person wants listed is not in the directory yet. */
function waitingFor(h: HelperRow): OwnHelper["waitingFor"] {
  if (h.status !== "listed") return "listing";
  if (h.languages.length === 0) return "language";
  return null;
}

async function credentialsOf(db: Db, helperIds: string[]): Promise<CredentialRow[]> {
  if (helperIds.length === 0) return [];
  return db
    .select()
    .from(credentials)
    .where(inArray(credentials.helperId, helperIds))
    .orderBy(asc(credentials.submittedAt));
}

/** What each of these providers is called now ("Lawyer · checked…" or "… as stated"), by id. */
export async function kindLabels(db: Db, rows: { id: string; kind: HelperKind }[], now = new Date()): Promise<Map<string, KindLabel>> {
  const creds = await credentialsOf(db, [...new Set(rows.map((r) => r.id))]);
  return new Map(
    rows.map((h) => [
      h.id,
      kindLabel(h.kind, {
        credentials: creds
          .filter((c) => c.helperId === h.id)
          .flatMap((c) => {
            const badge = badgeOf(c, now);
            return badge ? [{ kind: c.kind, jurisdiction: c.jurisdiction, badge }] : [];
          }),
      }),
    ]),
  );
}

export async function helperBySub(db: Db, sub: string): Promise<HelperRow | null> {
  const [row] = await db.select().from(helpers).where(eq(helpers.sub, sub));
  return row ?? null;
}

export async function ownHelper(db: Db, sub: string, now = new Date()): Promise<OwnHelper | null> {
  const h = await helperBySub(db, sub);
  if (!h) return null;
  const creds = await credentialsOf(db, [h.id]);
  const pub = toPublic(h, creds, now);
  const waiting = waitingFor(h);
  return {
    ...pub,
    status: h.status,
    declaredJurisdictions: h.jurisdictions,
    visible: waiting === null,
    waitingFor: waiting,
    credentials: creds.map((c) => ({
      id: c.id,
      kind: c.kind,
      jurisdiction: c.jurisdiction,
      badge: badgeOf(c, now),
      status: c.status,
      reviewNote: c.reviewNote,
      submittedAt: iso(c.submittedAt),
      expiresAt: c.expiresAt ? iso(c.expiresAt) : null,
    })),
  };
}

/** Create or change the caller's own profile. */
export async function saveHelper(db: Db, sub: string, input: HelperInput): Promise<string> {
  const data = HelperInput.parse(input);
  const existing = await helperBySub(db, sub);
  const values = {
    kind: data.kind,
    name: data.name,
    headline: data.headline,
    bio: data.bio,
    jurisdictions: [...new Set(data.jurisdictions)],
    areas: [...new Set(data.areas)],
    languages: [...new Set(data.languages)],
    serviceUrl: data.serviceUrl,
    status: data.status,
    updatedAt: new Date(),
  };
  if (existing) {
    await db.update(helpers).set(values).where(eq(helpers.id, existing.id));
    return existing.id;
  }
  const id = randomUUID();
  // A unique index on `sub` makes a double submit the second writer's no-op.
  await db.insert(helpers).values({ id, sub, ...values }).onConflictDoNothing();
  return (await helperBySub(db, sub))!.id;
}

/** Remove the caller's profile, with its credentials and engagements. Their matters stay. */
export async function deleteHelper(db: Db, sub: string): Promise<void> {
  await db.delete(helpers).where(eq(helpers.sub, sub));
}

/**
 * Everyone the directory shows: listed, with at least one language. No
 * credential is needed to be shown; what each one is worth is on its badge.
 * Search and facets run over this list (searchkit, listkit), so it is the
 * whole list; at a few thousand profiles it moves to a query per facet.
 */
export async function directory(db: Db, now = new Date()): Promise<PublicHelper[]> {
  const rows = await db
    .select()
    .from(helpers)
    .where(eq(helpers.status, "listed"))
    .orderBy(desc(helpers.updatedAt))
    .limit(2000);
  const creds = await credentialsOf(
    db,
    rows.map((r) => r.id),
  );
  return rows
    .map((h) => toPublic(h, creds.filter((c) => c.helperId === h.id), now))
    .filter((_, i) => waitingFor(rows[i]!) === null);
}

/** One public profile, or null if it is not shown. */
export async function publicHelper(db: Db, id: string, now = new Date()): Promise<PublicHelper | null> {
  if (!z.uuid().safeParse(id).success) return null;
  const [h] = await db.select().from(helpers).where(eq(helpers.id, id));
  if (!h) return null;
  const pub = toPublic(h, await credentialsOf(db, [h.id]), now);
  return waitingFor(h) === null ? pub : null;
}

// ── Credentials ─────────────────────────────────────────────────────────────

function credentialSealer(master: Buffer, row: { id: string; sealedKey: string }) {
  // The matter envelope is generic: a data key sealed by the master key and
  // bound to an id. A credential is its own record, with its own key.
  return matterSealer(openMatterKey(master, row.sealedKey, `credential:${row.id}`), `credential:${row.id}`);
}

/** One open credential of a kind per place: a second is the same claim twice. */
async function refuseDuplicate(db: Db, helperId: string, kind: CredentialKind, jurisdiction: string) {
  const open = await db
    .select({ id: credentials.id })
    .from(credentials)
    .where(
      and(
        eq(credentials.helperId, helperId),
        eq(credentials.kind, kind),
        eq(credentials.jurisdiction, jurisdiction),
        inArray(credentials.status, ["pending", "verified"]),
      ),
    );
  if (open.length) throw new Refused("already_submitted");
}

/**
 * A provider lists a credential nobody checks. It is public at once, as
 * "As stated by the provider", never enters the review queue and cannot be
 * verified (reviewCredential refuses it).
 */
export async function stateCredential(db: Db, master: Buffer, sub: string, input: StatedCredentialInput): Promise<string> {
  const data = StatedCredentialInput.parse(input);
  const h = await helperBySub(db, sub);
  if (!h) throw new Refused("no_profile");
  await refuseDuplicate(db, h.id, data.kind, data.jurisdiction);
  const id = randomUUID();
  const { key, sealed } = newMatterKey(master, `credential:${id}`);
  const none: Evidence = { legalName: "", registerNumber: "", registerUrl: "", note: "" };
  await db.insert(credentials).values({
    id,
    helperId: h.id,
    kind: data.kind,
    jurisdiction: data.jurisdiction,
    sealedKey: sealed,
    sealedEvidence: matterSealer(key, `credential:${id}`).seal("evidence", none),
  });
  return id;
}

/**
 * A provider of any kind lists a bar admission and asks Causius to check it in
 * the public register. Until a reviewer has, it is shown as stated.
 */
export async function submitCredential(db: Db, master: Buffer, sub: string, input: CredentialInput): Promise<string> {
  const data = CredentialInput.parse(input);
  const h = await helperBySub(db, sub);
  if (!h) throw new Refused("no_profile");
  await refuseDuplicate(db, h.id, "bar_admission", data.jurisdiction);
  const id = randomUUID();
  const { key, sealed } = newMatterKey(master, `credential:${id}`);
  const sealer = matterSealer(key, `credential:${id}`);
  const evidence: Evidence = {
    legalName: data.legalName,
    registerNumber: data.registerNumber,
    registerUrl: data.registerUrl,
    note: data.note,
  };
  await db.insert(credentials).values({
    id,
    helperId: h.id,
    kind: "bar_admission",
    jurisdiction: data.jurisdiction,
    sealedKey: sealed,
    sealedEvidence: sealer.seal("evidence", evidence),
  });
  return id;
}

/** The person withdraws a credential of their own: pending ones are deleted, verified ones revoked. */
export async function withdrawCredential(db: Db, sub: string, credentialId: string): Promise<boolean> {
  if (!z.uuid().safeParse(credentialId).success) return false;
  const h = await helperBySub(db, sub);
  if (!h) return false;
  const [c] = await db
    .select()
    .from(credentials)
    .where(and(eq(credentials.id, credentialId), eq(credentials.helperId, h.id)));
  if (!c) return false;
  if (c.status === "verified") {
    await db
      .update(credentials)
      .set({ status: "revoked", sealedDisclosures: null })
      .where(eq(credentials.id, c.id));
  } else {
    await db.delete(credentials).where(eq(credentials.id, c.id));
  }
  return true;
}

export interface ReviewItem {
  id: string;
  kind: CredentialKind;
  /** What the public is shown for it while it waits: always "stated". */
  badge: CredentialBadge | null;
  jurisdiction: string;
  status: CredentialRow["status"];
  submittedAt: string;
  helper: { id: string; name: string; kind: HelperKind };
  evidence: Evidence;
}

/** What waits for a reviewer, oldest first, with the evidence opened. Only what a register can settle. */
export async function reviewQueue(db: Db, master: Buffer, now = new Date()): Promise<ReviewItem[]> {
  const rows = await db
    .select({ c: credentials, h: helpers })
    .from(credentials)
    .innerJoin(helpers, eq(helpers.id, credentials.helperId))
    .where(and(eq(credentials.status, "pending"), inArray(credentials.kind, [...REGISTER_CHECKED_KINDS])))
    .orderBy(asc(credentials.submittedAt))
    .limit(200);
  return rows.map(({ c, h }) => ({
    id: c.id,
    kind: c.kind,
    badge: badgeOf(c, now),
    jurisdiction: c.jurisdiction,
    status: c.status,
    submittedAt: iso(c.submittedAt),
    helper: { id: h.id, name: h.name, kind: h.kind },
    evidence: credentialSealer(master, c).open<Evidence>("evidence", c.sealedEvidence),
  }));
}

/**
 * A reviewer's decision. Verifying issues the signed attestation and keeps its
 * disclosures sealed for the lawyer; rejecting tells them why; revoking
 * withdraws a verification (the public profile stops showing it at once).
 * Nobody reviews their own credential.
 */
export async function reviewCredential(
  db: Db,
  master: Buffer,
  reviewerSub: string,
  credentialId: string,
  decision: { action: "verify" | "reject" | "revoke"; note?: string },
  now = new Date(),
): Promise<boolean> {
  if (!z.uuid().safeParse(credentialId).success) return false;
  const [row] = await db
    .select({ c: credentials, h: helpers })
    .from(credentials)
    .innerJoin(helpers, eq(helpers.id, credentials.helperId))
    .where(eq(credentials.id, credentialId));
  if (!row) return false;
  const { c, h } = row;
  if (h.sub === reviewerSub) throw new Refused("own_credential");
  const from = decision.action === "revoke" ? "verified" : "pending";
  if (c.status !== from) throw new Refused("already_decided");
  // There is no register to read a stated credential against, so nothing to attest.
  if (decision.action === "verify" && !isRegisterChecked(c.kind)) throw new Refused("not_checkable");
  const note = decision.note?.trim().slice(0, 1000) || null;
  const decided = { reviewedBySub: reviewerSub, reviewedAt: now, reviewNote: note };

  if (decision.action === "verify") {
    const sealer = credentialSealer(master, c);
    const evidence = sealer.open<Evidence>("evidence", c.sealedEvidence);
    const att = issueAttestation(
      master,
      {
        credentialId: c.id,
        helperId: h.id,
        jurisdiction: c.jurisdiction,
        legalName: evidence.legalName,
        registerNumber: evidence.registerNumber,
      },
      now,
    );
    await db
      .update(credentials)
      .set({
        ...decided,
        status: "verified",
        token: att.token,
        expiresAt: att.expiresAt,
        sealedDisclosures: sealer.seal("disclosures", att.disclosures),
      })
      .where(and(eq(credentials.id, c.id), eq(credentials.status, "pending")));
    return true;
  }
  await db
    .update(credentials)
    .set({
      ...decided,
      status: decision.action === "reject" ? "rejected" : "revoked",
      ...(decision.action === "revoke" ? { sealedDisclosures: null } : {}),
    })
    .where(and(eq(credentials.id, c.id), eq(credentials.status, from)));
  return true;
}

/**
 * What a lawyer hands a client on taking their matter: the name Causius
 * checked, and for each verified admission the token with the disclosures
 * that prove the name is that one. Only ever read for the helper themselves.
 */
export async function disclosureFor(
  db: Db,
  master: Buffer,
  helperId: string,
  now = new Date(),
): Promise<{ legalName: string; attestations: { token: string; disclosures: string[] }[] } | null> {
  const rows = (await credentialsOf(db, [helperId])).filter(
    (c) => badgeOf(c, now) === "checked" && c.sealedDisclosures,
  );
  if (rows.length === 0) return null;
  const opened = rows.map((c) => {
    const sealer = credentialSealer(master, c);
    return {
      evidence: sealer.open<Evidence>("evidence", c.sealedEvidence),
      token: c.token!,
      disclosures: sealer.open<string[]>("disclosures", c.sealedDisclosures!),
    };
  });
  return {
    legalName: opened[0]!.evidence.legalName,
    attestations: opened.map(({ token, disclosures }) => ({ token, disclosures })),
  };
}

/** Is this credential currently good? For the public verifier: a valid signature on a revoked one is not. */
export async function credentialStatus(db: Db, credentialId: string): Promise<CredentialRow["status"] | null> {
  if (!z.uuid().safeParse(credentialId).success) return null;
  const [c] = await db
    .select({ status: credentials.status })
    .from(credentials)
    .where(eq(credentials.id, credentialId));
  return c?.status ?? null;
}
