import { randomUUID } from "node:crypto";
import { and, asc, desc, eq, inArray, isNull, sql } from "drizzle-orm";
import { z } from "zod";
import {
  matterSealer,
  newMatterKey,
  openMatterKey,
  openMemberKey,
  type MatterSealer,
} from "../crypto";
import type { Db } from "../db";
import {
  approvals,
  documents,
  events,
  items,
  matters,
  participants,
} from "../db/schema";
import { zurichToday } from "../dates";
import { isPassed } from "../plan";
import { storedKind, type StoredSourceKind } from "../deadline";
import { applyRedactions, assignTokens, findPersonalData } from "../redact";
import { WORKFLOW_IDS } from "../workflows";
import { anonymiseView, anonymiser, maskParticipants } from "./anonymise";
import { stripMarkup } from "./tool-markup";
import { caseSpaceEnabled, ROOM_RIGHTS, type RoomRole } from "./room-policy";
import type { Locale } from "@/i18n/routing";
import { withDocumentNames } from "./doc-names";
import { draftLanguage } from "./draft-language";
import { supersededDrafts } from "./draft-match";

/**
 * The matter engine: everything that reads or writes a matter goes through
 * here, and every entry point takes the caller's `sub` and checks that they
 * take part in the matter before touching it. A route cannot forget the check,
 * because there is no way in without it.
 *
 * Domain-agnostic on purpose. Nothing below knows it is about law; Diplodoctor
 * (health) and accounting will run on the same engine, and when the second
 * one adopts it, this directory becomes a package (fleet SHARED.md: extract at
 * the second consumer, not the first).
 */

export const ROLES = ["owner", "helper", "counsel", "advisor", "observer"] as const;
export type Role = (typeof ROLES)[number];

export function asRoomRole(role: Role): RoomRole {
  return role === "owner" ? "client" : role === "helper" ? "advisor" : role;
}

export const MatterCore = z.object({
  title: z.string().trim().min(1).max(200),
  summary: z.string().trim().max(4000).default(""),
  area: z.string().trim().max(120).default(""),
  facts: z.array(z.string().trim().min(1).max(1000)).max(200).default([]),
  /** Words the owner wants kept from any model: their name, their employer. */
  hide: z.array(z.string().trim().min(2).max(120)).max(100).default([]),
  /** The common problem this matter started from (lib/workflows.ts), if any. */
  workflow: z.enum(WORKFLOW_IDS).optional(),
  /** Who set the matter's jurisdiction: the person, or Causius from their words. Absent when none is set. */
  jurisdictionBy: z.enum(["owner", "model"]).optional(),
  /** The model was told once to add the amounts line to an older summary (round 4, item 4). */
  amountsLineAsked: z.boolean().optional(),
});
export type MatterCore = z.infer<typeof MatterCore>;

/**
 * The words a new matter keeps from every model: the person's account name
 * and whatever they listed. Only words a model could recognise someone by
 * are kept (2 to 120 characters, as MatterCore requires): an account named
 * "J" could not open a matter at all while its name was passed through as is.
 */
export function wordsToHide(accountName: string | null | undefined, listed: readonly string[] = []): string[] {
  return [...new Set([accountName ?? "", ...listed].map((w) => w.trim()).filter((w) => w.length >= 2 && w.length <= 120))];
}

/** The title a matter has until it gets a better one. */
export const DEFAULT_TITLE = "New matter";

const SUBJECT_LINE = /^\s*(?:Re|Subject|Betreff|Objet|Oggetto)\s*:\s*(.+)$/im;
/** A salutation at the start of a line or a sentence, up to its comma or the line's end (QA, 7 Dec: "Dear Mr …, We write …"). */
const GREETING =
  /(^|[.!?]\s+)[ \t]*(?:Dear|Sehr geehrte[rs]?|Guten Tag|Madame|Monsieur|Mesdames|Messieurs|Gentil[ei]|Egregi[oa]|Spettabile|To whom it may concern)\b[^,\n]{0,60}(?:,|\n|$)/gim;

/**
 * A title from the person's first words: the letter's subject line when it has
 * one, else what they wrote without the salutation and the words they hide,
 * cut at a word near 60 characters. A prefix of their own ("QA TEST") stays.
 */
export function fallbackTitle(text: string, hide: readonly string[] = []): string {
  let source = SUBJECT_LINE.exec(text)?.[1] ?? text;
  for (let i = 0; i < 2; i++) source = source.replace(GREETING, "$1");
  for (const word of hide) if (word.trim()) source = source.split(word).join(" ");
  const flat = source.replace(/[#*_`>\[\]]/g, " ").replace(/\s+/g, " ").trim();
  if (flat.length <= 60) return flat;
  const cut = flat.slice(0, 60);
  const at = cut.lastIndexOf(" ");
  return `${(at > 30 ? cut.slice(0, at) : cut).replace(/[\s,;:.\-–]+$/, "")}…`;
}

export const JURISDICTION = /^[A-Z]{2}(-[A-Z0-9]{1,3})?$/;

export type MessageEvent = {
  id: number;
  at: string;
  kind: "message";
  actor: string;
  role: "user" | "assistant";
  actorAlias?: string;
  text: string;
  /** Web sources the agent cited in this message, by fact id. */
  sources?: { id: string; title: string; url: string }[];
  /** One-tap replies the agent suggested after this answer; the text never carries them. */
  replies?: string[];
  /** Sources the agent read on the way that the answer does not cite: shown collapsed under it. */
  consulted?: { id: string; title: string; url: string }[];
};
export type StepEvent = {
  id: number;
  at: string;
  kind: "step";
  actor: string;
  /** What the agent did, in one line for the reader. */
  tool: string;
  summary: string;
};
export type MatterEvent = MessageEvent | StepEvent;

export interface Item {
  id: string;
  kind: "deadline" | "task";
  due: string | null;
  status: "open" | "done";
  label: string;
  quote?: string;
  /** Where a date comes from: letter or user. Absent on older items; see resolveDeadlineSource. */
  source?: StoredSourceKind;
  /** A date that had already gone when it was recorded: shown grey as passed, never as the next due. */
  passed?: boolean;
}

export interface Approval {
  id: string;
  status: "pending" | "approved" | "rejected";
  action: string;
  summary: string;
  documentId?: string;
  requestedAt: string;
  decidedAt?: string;
}

export interface DocumentMeta {
  id: string;
  name: string;
  mime: string;
  origin: "upload" | "draft";
  /** Who a draft is addressed to (draft_document's `to`); absent on older drafts and uploads. */
  to?: "company" | "authority" | "person";
  /** The language a draft is written in, read from its text; absent when it cannot be told. */
  language?: Locale;
  /** A draft another, newer draft of the same purpose replaces: shown under "Earlier versions", never given to the model. */
  supersededBy?: string;
  size: number;
  createdAt: string;
}

export type Sees = "full" | "anonymised";

export interface MatterView {
  id: string;
  role: Role;
  /** What the reader is shown: placeholders instead of the owner's details, or everything. */
  sees: Sees;
  status: "open" | "waiting" | "closed";
  jurisdiction: string | null;
  core: MatterCore;
  participants: { sub: string; role: Role; alias: string }[];
  events: MatterEvent[];
  items: Item[];
  approvals: Approval[];
  documents: DocumentMeta[];
  createdAt: string;
  updatedAt: string;
}

export interface MatterSummary {
  id: string;
  title: string;
  area: string;
  jurisdiction: string | null;
  status: "open" | "waiting" | "closed";
  /** The reader's part in it: their own matter, or one they help on. */
  role: Role;
  /** The earliest open deadline; else the latest deadline recorded as passed (`passed`). Tasks never count. */
  nextDue: { date: string; label: string; passed?: boolean } | null;
  pendingApprovals: number;
  updatedAt: string;
}

/** An opened matter: its row, the caller's role, and the sealer for its fields. */
export interface OpenMatter {
  id: string;
  role: Role;
  sees: Sees;
  sealer: MatterSealer;
  sharedRoom?: boolean;
  roomMember?: boolean;
  alias?: string;
}

export class NotAllowed extends Error {}

const iso = (d: Date | string) => (d instanceof Date ? d.toISOString() : d);

export async function openMatter(
  db: Db,
  master: Buffer,
  matterId: string,
  sub: string,
): Promise<OpenMatter | null> {
  if (!z.uuid().safeParse(matterId).success) return null;
  const rows = await db
    .select({ sealedKey: matters.sealedKey, role: participants.role, sees: participants.sees, memberKey: participants.sealedMemberKey, shared: matters.roomShared, alias: participants.alias })
    .from(matters)
    .innerJoin(
      participants,
      and(eq(participants.matterId, matters.id), eq(participants.sub, sub)),
    )
    .where(eq(matters.id, matterId))
    .limit(1);
  const row = rows[0];
  if (!row) return null;
  if ((row.memberKey && !caseSpaceEnabled()) || (row.shared && row.role !== "owner" && !row.memberKey)) return null;
  if (!ROOM_RIGHTS[asRoomRole(row.role)].read) return null;
  const key = row.memberKey
    ? openMemberKey(master, row.memberKey, matterId, sub)
    : openMatterKey(master, row.sealedKey, matterId);
  return { id: matterId, role: row.role, sees: row.sees, sealer: matterSealer(key, matterId), roomMember: Boolean(row.memberKey), sharedRoom: row.shared, alias: row.alias };

}

export async function lockMatter(tx: Parameters<Parameters<Db["transaction"]>[0]>[0], id: string) {
  const [matter] = await tx.select().from(matters).where(eq(matters.id, id)).for("update");
  return matter;
}

async function touch(db: Db, matterId: string) {
  await db
    .update(matters)
    .set({ updatedAt: new Date() })
    .where(eq(matters.id, matterId));
}

export async function createMatter(
  db: Db,
  master: Buffer,
  input: { ownerSub: string; core: MatterCore; jurisdiction?: string | null },
): Promise<string> {
  const id = randomUUID();
  const { key, sealed: sealedKey } = newMatterKey(master, id);
  const sealer = matterSealer(key, id);
  const jurisdiction =
    input.jurisdiction && JURISDICTION.test(input.jurisdiction)
      ? input.jurisdiction
      : null;
  // A place given when the matter is opened is the person's own choice.
  const core = MatterCore.parse({ ...input.core, jurisdictionBy: jurisdiction ? "owner" : undefined });
  await db.transaction(async (tx) => {
    await tx.insert(matters).values({
      id,
      ownerSub: input.ownerSub,
      sealedKey,
      sealed: sealer.seal("core", core),
      jurisdiction,
    });
    await tx.insert(participants).values({
      matterId: id,
      sub: input.ownerSub,
      role: "owner",
      // A role, never a name: this column is not sealed. A person's real name
      // lives in the sealed core's words to hide.
      alias: "Client",
    });
  });
  return id;
}

export async function readCore(db: Db, m: OpenMatter): Promise<MatterCore> {
  const [row] = await db
    .select({ sealed: matters.sealed })
    .from(matters)
    .where(eq(matters.id, m.id));
  return MatterCore.parse(m.sealer.open("core", row!.sealed));
}

export async function updateCore(
  db: Db,
  m: OpenMatter,
  change: (core: MatterCore) => MatterCore,
  jurisdiction?: string | null,
): Promise<MatterCore> {
  if (m.roomMember) throw new NotAllowed("room members write in the thread");
  if (!ROOM_RIGHTS[asRoomRole(m.role)].write)
    throw new NotAllowed("observers cannot change a matter");
  const next = MatterCore.parse(change(await readCore(db, m)));
  await db
    .update(matters)
    .set({
      sealed: m.sealer.seal("core", next),
      updatedAt: new Date(),
    })
    .where(eq(matters.id, m.id));
  // A saved jurisdiction is never replaced here: a model that guesses "US" for
  // a Zürich client must not erase the canton. Only the owner changes it, by
  // setJurisdiction. A code is saved only into an empty place.
  if (jurisdiction && JURISDICTION.test(jurisdiction))
    await db
      .update(matters)
      .set({ jurisdiction })
      .where(and(eq(matters.id, m.id), isNull(matters.jurisdiction)));
  return next;
}

/**
 * The jurisdiction, set or corrected. By the owner it replaces whatever is
 * there (null clears); by the model (`by: "model"`) it fills an empty place
 * only and says whether it did. Who set it is kept in the sealed core, so
 * the header can say "set by Causius, change?".
 */
export async function setJurisdiction(
  db: Db,
  m: OpenMatter,
  code: string | null,
  by: "owner" | "model",
): Promise<boolean> {
  if (m.roomMember) throw new NotAllowed("room members write in the thread");
  if (!ROOM_RIGHTS[asRoomRole(m.role)].write) throw new NotAllowed("observers cannot change a matter");
  if (by === "owner" && m.role !== "owner") throw new NotAllowed("only the owner sets the jurisdiction");
  if (code !== null && !JURISDICTION.test(code)) return false;
  const updated = await db
    .update(matters)
    .set({ jurisdiction: code, updatedAt: new Date() })
    .where(and(eq(matters.id, m.id), by === "model" ? isNull(matters.jurisdiction) : undefined))
    .returning({ id: matters.id });
  if (updated.length === 0) return false;
  await updateCore(db, m, (c) => ({ ...c, jurisdictionBy: code === null ? undefined : by }));
  return true;
}

/**
 * A matter that still says "New matter" gets a title from the person's first
 * message, server-side and sealed like everything else. Called whenever a turn
 * ends, so a turn that never reached update_matter cannot leave it unnamed.
 */
export async function ensureTitle(db: Db, m: OpenMatter): Promise<void> {
  if (!ROOM_RIGHTS[asRoomRole(m.role)].write) return;
  const core = await readCore(db, m);
  if (core.title !== DEFAULT_TITLE) return;
  const rows = await db
    .select({ sealed: events.sealed })
    .from(events)
    .where(and(eq(events.matterId, m.id), eq(events.kind, "message")))
    .orderBy(asc(events.id))
    .limit(20);
  for (const row of rows) {
    const body = m.sealer.open<{ role?: string; text?: string }>("event", row.sealed);
    if (body.role === "user" && body.text?.trim()) {
      const title = fallbackTitle(body.text, core.hide);
      if (title) await updateCore(db, m, (c) => (c.title === DEFAULT_TITLE ? { ...c, title } : c));
      return;
    }
  }
}

export async function appendMessage(
  db: Db,
  m: OpenMatter,
  msg: {
    actor: string;
    role: "user" | "assistant";
    text: string;
    sources?: MessageEvent["sources"];
    replies?: string[];
    consulted?: MessageEvent["consulted"];
    dedupeKey?: string;
  },
): Promise<number> {
  if (msg.role === "user" && !ROOM_RIGHTS[asRoomRole(m.role)].write)
    throw new NotAllowed("observers cannot write");
  // Tool-call markup is never an answer (live, 7 Dec): stripped, and nothing stored if nothing is left.
  if (msg.role === "assistant") {
    msg = { ...msg, text: stripMarkup(msg.text) };
    if (!msg.text.trim()) return 0;
  }
  const [row] = await db
    .insert(events)
    .values({
      matterId: m.id,
      kind: "message",
      actor: msg.actor,
      dedupeKey: msg.dedupeKey,
      sealed: m.sealer.seal("event", {
        role: msg.role,
        text: msg.text,
        actorAlias: m.roomMember ? m.alias : undefined,
        sources: msg.sources,
        replies: msg.replies,
        consulted: msg.consulted,
      }),
    })
    .returning({ id: events.id });
  await touch(db, m.id);
  return row!.id;
}

export async function appendStep(
  db: Db,
  m: OpenMatter,
  step: { tool: string; summary: string },
) {
  await db.insert(events).values({
    matterId: m.id,
    kind: "step",
    actor: "agent",
    sealed: m.sealer.seal("event", step),
  });
}

export async function addItem(
  db: Db,
  m: OpenMatter,
  item: {
    kind: "deadline" | "task";
    due: string | null;
    label: string;
    quote?: string;
    source?: StoredSourceKind;
    passed?: boolean;
  },
): Promise<string> {
  if (m.roomMember) throw new NotAllowed("room members write in the thread");
  // The same (kind, date, label) is one item: a turn that runs again after a
  // restart (lib/matters/turns.ts) must not record its deadlines twice.
  const same = await db
    .select({ id: items.id, sealed: items.sealed })
    .from(items)
    .where(and(eq(items.matterId, m.id), eq(items.kind, item.kind), item.due ? eq(items.due, item.due) : isNull(items.due)));
  const key = (label: string) => label.trim().replace(/\s+/g, " ").toLowerCase();
  for (const row of same)
    if (key(m.sealer.open<{ label: string }>("item", row.sealed).label) === key(item.label)) return row.id;
  const id = randomUUID();
  await db.insert(items).values({
    id,
    matterId: m.id,
    kind: item.kind,
    due: item.due,
    sealed: m.sealer.seal("item", {
      label: item.label,
      quote: item.quote,
      source: item.due ? (item.source ?? (item.kind === "task" ? "user" : storedKind(item.quote))) : undefined,
      passed: item.passed || undefined,
    }),
  });
  await touch(db, m.id);
  return id;
}

export async function setItemStatus(
  db: Db,
  m: OpenMatter,
  itemId: string,
  status: "open" | "done",
) {
  if (m.roomMember) throw new NotAllowed("room members write in the thread");
  if (!ROOM_RIGHTS[asRoomRole(m.role)].write)
    throw new NotAllowed("observers cannot change a matter");
  await db
    .update(items)
    .set({ status })
    .where(and(eq(items.id, itemId), eq(items.matterId, m.id)));
}

export async function requestApproval(
  db: Db,
  m: OpenMatter,
  a: { action: string; summary: string; documentId?: string },
): Promise<string> {
  if (m.roomMember) throw new NotAllowed("room members write in the thread");
  const id = randomUUID();
  await db
    .insert(approvals)
    .values({ id, matterId: m.id, sealed: m.sealer.seal("approval", a) });
  await touch(db, m.id);
  return id;
}

/** Only the owner decides what leaves their matter. */
export async function decideApproval(
  db: Db,
  m: OpenMatter,
  approvalId: string,
  decision: "approved" | "rejected",
  sub: string,
): Promise<boolean> {
  if (!ROOM_RIGHTS[asRoomRole(m.role)].approve) throw new NotAllowed("only the client decides");
  const updated = await db
    .update(approvals)
    .set({ status: decision, decidedBySub: sub, decidedAt: new Date() })
    .where(
      and(
        eq(approvals.id, approvalId),
        eq(approvals.matterId, m.id),
        eq(approvals.status, "pending"),
      ),
    )
    .returning({ id: approvals.id });
  return updated.length === 1;
}

export const MAX_DOCUMENT_CHARS = 200_000;

export async function addDocument(
  db: Db,
  m: OpenMatter,
  doc: {
    name: string;
    mime: string;
    origin: "upload" | "draft";
    to?: "company" | "authority" | "person";
    text: string;
    bySub: string;
  },
): Promise<string> {
  if (m.roomMember) throw new NotAllowed("room members write in the thread");
  if (!ROOM_RIGHTS[asRoomRole(m.role)].write)
    throw new NotAllowed("observers cannot add documents");
  // A draft holds no tool-call markup; one that is nothing but markup is not stored ("" is no id).
  const text = (doc.origin === "draft" ? stripMarkup(doc.text) : doc.text).slice(0, MAX_DOCUMENT_CHARS);
  if (doc.origin === "draft" && !text.trim()) return "";
  // A draft with the same name and body is the same draft: a turn that runs
  // again after a restart must not store its letter twice.
  if (doc.origin === "draft") {
    const same = await db
      .select({ id: documents.id, sealedMeta: documents.sealedMeta, sealedText: documents.sealedText, size: documents.size })
      .from(documents)
      .where(and(eq(documents.matterId, m.id), eq(documents.size, Buffer.byteLength(text, "utf8"))));
    for (const row of same) {
      const meta = m.sealer.open<{ name: string; origin: string }>("document-meta", row.sealedMeta);
      if (meta.origin === "draft" && meta.name === doc.name.slice(0, 200) && m.sealer.open<string>("document-text", row.sealedText) === text)
        return row.id;
    }
  }
  const id = randomUUID();
  await db.insert(documents).values({
    id,
    matterId: m.id,
    sealedMeta: m.sealer.seal("document-meta", {
      name: doc.name.slice(0, 200),
      mime: doc.mime,
      origin: doc.origin,
      ...(doc.to ? { to: doc.to } : {}),
    }),
    sealedText: m.sealer.seal("document-text", text),
    size: Buffer.byteLength(text, "utf8"),
    createdBySub: doc.bySub,
  });
  await touch(db, m.id);
  return id;
}

/**
 * A draft revised in place: the same document id, new name and text, resealed.
 * Only drafts, and only where documents may be added.
 */
export async function updateDocument(
  db: Db,
  m: OpenMatter,
  documentId: string,
  doc: { name: string; text: string; to?: "company" | "authority" | "person" },
): Promise<boolean> {
  if (m.roomMember) throw new NotAllowed("room members write in the thread");
  if (!ROOM_RIGHTS[asRoomRole(m.role)].write) throw new NotAllowed("observers cannot change documents");
  const current = await readDocumentRaw(db, m, documentId);
  if (!current || current.meta.origin !== "draft") return false;
  const text = stripMarkup(doc.text).slice(0, MAX_DOCUMENT_CHARS);
  if (!text.trim()) return false;
  await db
    .update(documents)
    .set({
      sealedMeta: m.sealer.seal("document-meta", {
        name: doc.name.slice(0, 200),
        mime: current.meta.mime,
        origin: "draft",
        ...((doc.to ?? current.meta.to) ? { to: doc.to ?? current.meta.to } : {}),
      }),
      sealedText: m.sealer.seal("document-text", text),
      size: Buffer.byteLength(text, "utf8"),
    })
    .where(and(eq(documents.id, documentId), eq(documents.matterId, m.id)));
  await touch(db, m.id);
  return true;
}

/**
 * One document, as the reader may see it: anonymised for a helper the owner
 * did not show their details to. The agent reads the matter as it is (it hides
 * personal details from the model on its own, lib/matters/agent.ts), so it
 * passes a matter opened with `sees: "full"`.
 */
export async function readDocument(
  db: Db,
  m: OpenMatter,
  documentId: string,
): Promise<{ meta: DocumentMeta; text: string } | null> {
  const doc = await readDocumentRaw(db, m, documentId);
  if (!doc || m.sees === "full") return doc;
  const hide = await anonymiserFor(db, m);
  return { meta: { ...doc.meta, name: hide(doc.meta.name) }, text: hide(doc.text) };
}

async function readDocumentRaw(
  db: Db,
  m: OpenMatter,
  documentId: string,
): Promise<{ meta: DocumentMeta; text: string } | null> {
  if (!z.uuid().safeParse(documentId).success) return null;
  const [row] = await db
    .select()
    .from(documents)
    .where(and(eq(documents.id, documentId), eq(documents.matterId, m.id)));
  if (!row) return null;
  const meta = m.sealer.open<Omit<DocumentMeta, "id" | "size" | "createdAt">>(
    "document-meta",
    row.sealedMeta,
  );
  return {
    meta: {
      ...meta,
      id: row.id,
      size: row.size,
      createdAt: iso(row.createdAt),
    },
    text: m.sealer.open<string>("document-text", row.sealedText),
  };
}

/**
 * The whole matter as `sub` may see it. Every reader but the owner sees other
 * participants under ids that mean nothing outside this matter, and a helper
 * the owner did not show their details to sees placeholders instead
 * (lib/matters/anonymise.ts). `raw` is for the agent, which works on the
 * matter itself and hides details from the model by its own rule.
 */
export async function loadMatter(
  db: Db,
  master: Buffer,
  matterId: string,
  sub: string,
  options: { raw?: boolean } = {},
): Promise<MatterView | null> {
  const m = await openMatter(db, master, matterId, sub);
  if (!m) return null;
  const view = await loadView(db, m);
  await markDrafts(db, m, view);
  // Answers stored before documents went by their title show it too, to the person and to the model.
  const own = view.events.flatMap((e) => (e.kind === "message" && e.role === "user" ? [e.text] : []));
  view.events = view.events.map((e) =>
    e.kind === "message" && e.role === "assistant" ? { ...e, text: withDocumentNames(e.text, view.documents, own) } : e,
  );
  if (options.raw) return view;
  const masked = maskParticipants(view, sub);
  if (m.sees === "full") return masked;
  const hide = anonymiser(view, await documentTexts(db, m, view));
  return anonymiseView(masked, hide);
}

/** Each draft with its language, and marked when a newer one of the same purpose replaces it (round 3): read-only. */
async function markDrafts(db: Db, m: OpenMatter, view: MatterView): Promise<void> {
  const drafts = view.documents.filter((d) => d.origin === "draft");
  const read = [];
  for (const d of drafts) {
    const doc = await readDocumentRaw(db, m, d.id);
    if (doc) read.push({ id: d.id, createdAt: d.createdAt, title: d.name, body: doc.text, to: d.to });
  }
  const by = supersededDrafts(read);
  const languages = new Map(read.map((d) => [d.id, draftLanguage(d.body)]));
  view.documents = view.documents.map((d) => {
    const language = languages.get(d.id);
    return { ...d, ...(by.has(d.id) ? { supersededBy: by.get(d.id) } : {}), ...(language ? { language } : {}) };
  });
}

async function documentTexts(db: Db, m: OpenMatter, view: MatterView): Promise<string[]> {
  const texts: string[] = [];
  for (const d of view.documents) {
    const doc = await readDocumentRaw(db, m, d.id);
    if (doc) texts.push(doc.text);
  }
  return texts;
}

async function anonymiserFor(db: Db, m: OpenMatter): Promise<(s: string) => string> {
  const view = await loadView(db, m);
  return anonymiser(view, await documentTexts(db, m, view));
}

async function loadView(db: Db, m: OpenMatter): Promise<MatterView> {
  const matterId = m.id;
  const [row] = await db.select().from(matters).where(eq(matters.id, matterId));
  const [ps, evs, its, aps, docs] = await Promise.all([
    db
      .select()
      .from(participants)
      .where(eq(participants.matterId, matterId))
      .orderBy(asc(participants.addedAt)),
    db
      .select()
      .from(events)
      .where(eq(events.matterId, matterId))
      .orderBy(asc(events.id)),
    db
      .select()
      .from(items)
      .where(eq(items.matterId, matterId))
      .orderBy(asc(items.due), asc(items.createdAt)),
    db
      .select()
      .from(approvals)
      .where(eq(approvals.matterId, matterId))
      .orderBy(desc(approvals.requestedAt)),
    db
      .select()
      .from(documents)
      .where(eq(documents.matterId, matterId))
      .orderBy(asc(documents.createdAt)),
  ]);

  return {
    id: matterId,
    role: m.role,
    sees: m.sees,
    status: row!.status,
    jurisdiction: row!.jurisdiction,
    core: MatterCore.parse(m.sealer.open("core", row!.sealed)),
    participants: ps.map((p) => ({ sub: p.sub, role: p.role, alias: p.alias })),
    events: evs.map((e): MatterEvent => {
      const body = m.sealer.open<Record<string, unknown>>("event", e.sealed);
      return e.kind === "message"
        ? {
            id: e.id,
            at: iso(e.at),
            kind: "message",
            actor: e.actor,
            role: body.role as "user" | "assistant",
            text: String(body.text ?? ""),
            actorAlias: typeof body.actorAlias === "string" ? body.actorAlias : undefined,
            sources: body.sources as MessageEvent["sources"],
            consulted: body.consulted as MessageEvent["consulted"],
            replies: Array.isArray(body.replies)
              ? body.replies.filter((r): r is string => typeof r === "string")
              : undefined,
          }
        : {
            id: e.id,
            at: iso(e.at),
            kind: "step",
            actor: e.actor,
            tool: String(body.tool),
            summary: String(body.summary),
          };
    }),
    items: its.map((i) => {
      const body = m.sealer.open<{ label: string; quote?: string; source?: StoredSourceKind; passed?: boolean }>(
        "item",
        i.sealed,
      );
      return {
        id: i.id,
        kind: i.kind,
        due: i.due,
        status: i.status,
        label: body.label,
        quote: body.quote,
        source: body.source,
        passed: body.passed,
      };
    }),
    approvals: aps.map((a) => {
      const body = m.sealer.open<{
        action: string;
        summary: string;
        documentId?: string;
      }>("approval", a.sealed);
      return {
        id: a.id,
        status: a.status,
        ...body,
        requestedAt: iso(a.requestedAt),
        decidedAt: a.decidedAt ? iso(a.decidedAt) : undefined,
      };
    }),
    documents: docs.map((d) => ({
      ...m.sealer.open<Omit<DocumentMeta, "id" | "size" | "createdAt">>(
        "document-meta",
        d.sealedMeta,
      ),
      id: d.id,
      size: d.size,
      createdAt: iso(d.createdAt),
    })),
    createdAt: iso(row!.createdAt),
    updatedAt: iso(row!.updatedAt),
  };
}

/** The caller's matters, newest activity first, with what needs attention. */
export async function listMatters(
  db: Db,
  master: Buffer,
  sub: string,
  /** Today in Zurich; injected in tests. */
  today: string = zurichToday(),
): Promise<MatterSummary[]> {
  const rows = await db
    .select({
      id: matters.id,
      sealed: matters.sealed,
      sealedKey: matters.sealedKey,
      jurisdiction: matters.jurisdiction,
      status: matters.status,
      updatedAt: matters.updatedAt,
      role: participants.role,
      sees: participants.sees,
      memberKey: participants.sealedMemberKey,
      shared: matters.roomShared,
    })
    .from(matters)
    .innerJoin(
      participants,
      and(eq(participants.matterId, matters.id), eq(participants.sub, sub)),
    )
    .orderBy(desc(matters.updatedAt))
    .limit(200);
  if (rows.length === 0) return [];
  const visible = rows.filter((r) => r.memberKey ? caseSpaceEnabled() : !r.shared || r.role === "owner");
  if (visible.length === 0) return [];
  const ids = visible.map((r) => r.id);
  const [dues, pending] = await Promise.all([
    db
      .select({
        matterId: items.matterId,
        due: items.due,
        sealed: items.sealed,
      })
      .from(items)
      .where(
        and(
          inArray(items.matterId, ids),
          eq(items.kind, "deadline"),
          eq(items.status, "open"),
          sql`${items.due} is not null`,
        ),
      )
      .orderBy(asc(items.due)),
    db
      .select({ matterId: approvals.matterId, n: sql<number>`count(*)::int` })
      .from(approvals)
      .where(
        and(inArray(approvals.matterId, ids), eq(approvals.status, "pending")),
      )
      .groupBy(approvals.matterId),
  ]);
  return visible.map((r) => {
    const key = r.memberKey ? openMemberKey(master, r.memberKey, r.id, sub) : openMatterKey(master, r.sealedKey, r.id);
    const sealer = matterSealer(key, r.id);
    const core = MatterCore.parse(sealer.open("core", r.sealed));
    // The next due is the earliest open deadline that has not passed; failing
    // that, the latest one that has (shown grey). Passed is the flag set when
    // the item was recorded OR a date before today: a deadline recorded as
    // open that has since gone by is not next. A task is a plan date and
    // never the next due.
    const mine = dues
      .filter((d) => d.matterId === r.id)
      .map((d) => ({ ...d, passed: isPassed({ due: d.due, passed: sealer.open<{ passed?: boolean }>("item", d.sealed).passed }, today) }));
    const next = mine.find((d) => !d.passed) ?? mine.filter((d) => d.passed).at(-1);
    const label = next?.due ? sealer.open<{ label: string }>("item", next.sealed).label : "";
    // A list line is anonymised by what it shows, against the owner's words to hide.
    const hide =
      r.sees === "anonymised"
        ? (s: string) => applyRedactions(s, assignTokens(findPersonalData(`${core.title}\n${core.area}\n${label}`, core.hide)))
        : (s: string) => s;
    return {
      id: r.id,
      title: hide(core.title),
      area: hide(core.area),
      jurisdiction: r.jurisdiction,
      status: r.status,
      role: r.role,
      nextDue: next?.due ? { date: next.due, label: hide(label), ...(next.passed ? { passed: true } : {}) } : null,
      pendingApprovals: pending.find((p) => p.matterId === r.id)?.n ?? 0,
      updatedAt: iso(r.updatedAt),
    };
  });
}

export async function deleteMatter(db: Db, m: OpenMatter) {
  if (m.role !== "owner")
    throw new NotAllowed("only the owner deletes a matter");
  const gone = await db.delete(matters).where(and(eq(matters.id, m.id), eq(matters.roomShared, false))).returning({ id: matters.id });
  if (!gone.length) throw new NotAllowed("shared rooms retain each side's record");
}
