import { randomUUID } from "node:crypto";
import { growthToday, type GrowthEvent, type GrowthToday, type Prospect } from "@bitbaum/adminkit/growth";
import { asc } from "drizzle-orm";
import { z } from "zod";
import { schema, type Db } from "../db";
import { draftFor, posts } from "./words";

/**
 * The prospects and the log of what happened with them. Both live in the
 * database: this repository is public, and a list of whom the owner writes to
 * is not. The rules (four touches at most, any answer ends the sequence) are
 * `@bitbaum/adminkit/growth`'s.
 */
const { growthEvents, growthProspects } = schema;

const line = (max: number) => z.string().trim().min(1).max(max);
const optional = <T extends z.ZodType>(type: T) => z.preprocess((v) => (typeof v === "string" && !v.trim() ? undefined : v), type.optional());

export const NewProspect = z.object({
  segment: z.enum(["sales", "partners"]),
  organisation: line(160),
  region: line(80),
  language: z.enum(["de", "en"]),
  role: line(120),
  name: optional(line(120)),
  email: optional(z.email().max(254)),
  signal: line(500),
  signalUrl: z.url({ protocol: /^https?$/ }).max(500),
  hook: line(500),
  ask: line(500),
});

/** What the owner can record by pressing a button. */
export const RECORDABLE = ["sent", "replied", "meeting", "customer", "closed", "reopened", "posted"] as const;
export const NewEvent = z
  .object({ subject: z.string().regex(/^(prospect|post):[a-z0-9-]{1,80}$/), kind: z.enum(RECORDABLE) })
  .refine((e) => e.subject.startsWith("post:") === (e.kind === "posted"));

export async function addProspect(db: Db, input: z.output<typeof NewProspect>): Promise<string> {
  const id = randomUUID();
  await db.insert(growthProspects).values({ id, ...input });
  return id;
}

export async function record(db: Db, event: z.output<typeof NewEvent>, actor: string, at = new Date()): Promise<void> {
  await db.insert(growthEvents).values({ ...event, actor, at });
}

/** Where everybody stands, whom to write to today, and the posts. `from` signs the drafts. */
export async function growth(db: Db, from: string | null, now = new Date()): Promise<GrowthToday> {
  const [rows, log] = await Promise.all([
    db.select().from(growthProspects).orderBy(asc(growthProspects.createdAt)),
    db.select().from(growthEvents).orderBy(asc(growthEvents.id)),
  ]);
  const events = new Map<string, GrowthEvent[]>();
  for (const e of log) {
    const list = events.get(e.subject) ?? [];
    list.push({ subject: e.subject, kind: e.kind as GrowthEvent["kind"], at: e.at.toISOString() });
    events.set(e.subject, list);
  }
  const prospects = rows.map(
    (r, order): Prospect => ({
      id: r.id,
      organisation: r.organisation,
      segment: r.segment,
      region: r.region,
      language: r.language,
      contact: { role: r.role, ...(r.name ? { name: r.name } : {}), ...(r.email ? { email: r.email } : {}) },
      signals: [{ kind: "published", text: r.signal, url: r.signalUrl, seen: r.createdAt.toISOString().slice(0, 10), tiesToPain: true }],
      why: r.signal,
      hook: r.hook,
      ask: r.ask,
      order,
    }),
  );
  return growthToday({ prospects, events, now, draft: (prospect, step, name) => draftFor(prospect, step, name, from), posts: posts() });
}
