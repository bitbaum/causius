import { and, asc, eq } from "drizzle-orm";
import { z } from "zod";
import type { MatterSealer } from "../crypto";
import { addDays, isIsoDate, zurichToday } from "../dates";
import type { Db } from "../db";
import { documents, roomContactLog } from "../db/schema";
import { asRoomRole, caseSpaceEnabled, CONTACT_KINDS, ROOM_RIGHTS, type RoomRole } from "./room-policy";
import { lockMatter, openMatter, type OpenMatter } from "./store";

/**
 * Whom the people in a room talked to outside it: a letter to an authority, a
 * call with the other side. The client reads here what is done for them.
 *
 * One append-only log. An entry is what its rows add up to, so its earlier
 * versions, who wrote them and every change are kept without a second record
 * that could disagree. Nothing in this file updates or deletes a row.
 */
const Entry = z.object({
  date: z.string().refine(isIsoDate),
  with: z.string().trim().min(1).max(200),
  kind: z.enum(CONTACT_KINDS),
  line: z.string().trim().min(1).max(300),
  documentId: z.uuid().nullable().default(null),
});
type Entry = z.infer<typeof Entry>;

const contactId = z.uuid();
const words = z.string().trim().min(1).max(1000);
export const ContactChange = z.discriminatedUnion("action", [
  z.object({ action: z.literal("log"), contactId, entry: Entry }),
  z.object({ action: z.literal("edit"), contactId, entry: Entry }),
  z.object({ action: z.literal("hide"), contactId, text: z.string().trim().min(3).max(300) }),
  z.object({ action: z.literal("show"), contactId }),
  z.object({ action: z.literal("ask"), contactId, text: words }),
  z.object({ action: z.literal("answer"), contactId, text: words }),
]);
export type ContactChange = z.infer<typeof ContactChange>;

/** Who wrote a row, as the room knows them. Sealed with it, so a member who has left keeps their alias here. */
type By = { role: RoomRole; alias?: string };
type Body = { by: By; entry?: Entry; text?: string };
type Row = typeof roomContactLog.$inferSelect;

export type ContactVersion = Entry & { at: string };
export type ContactView = {
  id: string;
  mine: boolean;
  by: By;
  /** Always shown, also for a hidden entry: that something happened, and when. */
  date: string;
  kind: Entry["kind"];
  /** Absent when the entry is hidden from the reader. */
  shown?: Pick<Entry, "with" | "line" | "documentId">;
  earlier: ContactVersion[];
  hidden?: { reason: string; at: string };
  talk: { action: "ask" | "answer"; text: string; at: string; by: By }[];
  waiting: boolean;
};

const right = (m: OpenMatter) => ROOM_RIGHTS[asRoomRole(m.role)];

/** Add up one entry's rows, oldest first, for one reader. Only its author reads a hidden entry. */
function view(rows: Row[], sealer: MatterSealer, reader: string): ContactView {
  const first = rows[0]!;
  const mine = first.actor === reader;
  const versions: ContactVersion[] = [];
  const talk: ContactView["talk"] = [];
  let by: By | undefined;
  let hidden: ContactView["hidden"];
  for (const row of rows) {
    const body = sealer.open<Body>("contact", row.sealedBody);
    const at = row.at.toISOString();
    by ??= body.by;
    if (body.entry) versions.push({ ...body.entry, at });
    else if (row.action === "hide") hidden = { reason: body.text!, at };
    else if (row.action === "show") hidden = undefined;
    else if (row.action === "ask" || row.action === "answer") talk.push({ action: row.action, text: body.text!, at, by: body.by });
  }
  const now = versions.at(-1)!;
  const open = mine || !hidden;
  return {
    id: first.contactId,
    mine,
    by: by!,
    date: now.date,
    kind: now.kind,
    ...(open ? { shown: { with: now.with, line: now.line, documentId: now.documentId } } : {}),
    earlier: open ? versions.slice(0, -1).reverse() : [],
    ...(hidden ? { hidden } : {}),
    talk,
    waiting: talk.at(-1)?.action === "ask",
  };
}

/** The timeline, newest contact first. Undefined where there is no shared room to have one. */
export async function listContacts(db: Db, master: Buffer, matterId: string, sub: string): Promise<ContactView[] | undefined> {
  if (!caseSpaceEnabled()) return undefined;
  const m = await openMatter(db, master, matterId, sub);
  if (!m?.sharedRoom) return undefined;
  const rows = await db.select().from(roomContactLog).where(eq(roomContactLog.matterId, matterId)).orderBy(asc(roomContactLog.id));
  const entries = new Map<string, Row[]>();
  for (const row of rows) entries.set(row.contactId, [...(entries.get(row.contactId) ?? []), row]);
  return [...entries.values()].map((of) => view(of, m.sealer, sub)).reverse().sort((a, b) => b.date.localeCompare(a.date));
}

export type ContactResult = "ok" | "not_found" | "not_allowed" | "bad_request";

export async function changeContact(
  db: Db, master: Buffer, matterId: string, sub: string, change: ContactChange, now = new Date(),
): Promise<ContactResult> {
  if (!caseSpaceEnabled() || !z.uuid().safeParse(matterId).success) return "not_found";
  return db.transaction(async (tx) => {
    if (!await lockMatter(tx, matterId)) return "not_found";
    const m = await openMatter(tx as unknown as Db, master, matterId, sub);
    if (!m?.sharedRoom) return "not_found";
    if (!right(m).write) return "not_allowed";

    const rows = await tx.select().from(roomContactLog)
      .where(and(eq(roomContactLog.matterId, matterId), eq(roomContactLog.contactId, change.contactId)))
      .orderBy(asc(roomContactLog.id));
    const mine = rows[0]?.actor === sub;
    // The browser names the entry, so the same request sent twice makes one.
    if (change.action === "log" && rows.length) return mine ? "ok" : "not_allowed";
    if (change.action !== "log" && !rows.length) return "not_found";

    const hidden = rows.length ? Boolean(view(rows, m.sealer, sub).hidden) : false;
    const allowed = {
      log: true,
      // Nobody rewrites what another person wrote down.
      edit: mine,
      // Lawyer's secrecy is the ground for hiding, so only counsel can, and only their own.
      hide: mine && right(m).hide && !hidden,
      show: mine && hidden,
      ask: m.role === "owner" && !mine,
      answer: m.role !== "owner",
    }[change.action];
    if (!allowed) return "not_allowed";

    if ("entry" in change) {
      // What has happened, not what is planned; one day of room for other time zones.
      if (change.entry.date > addDays(zurichToday(now), 1)) return "bad_request";
      if (change.entry.documentId) {
        const [doc] = await tx.select({ id: documents.id }).from(documents)
          .where(and(eq(documents.id, change.entry.documentId), eq(documents.matterId, matterId)));
        if (!doc) return "bad_request";
      }
    }
    const role = asRoomRole(m.role);
    const body: Body = {
      by: role === "client" ? { role } : { role, alias: m.alias },
      ...("entry" in change ? { entry: change.entry } : {}),
      ...("text" in change ? { text: change.text } : {}),
    };
    await tx.insert(roomContactLog).values({
      matterId, contactId: change.contactId, actor: sub, action: change.action, sealedBody: m.sealer.seal("contact", body), at: now,
    });
    return "ok";
  });
}
