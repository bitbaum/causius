import { accountUsage } from "@bitbaum/accountkit/auth/usage";
import { usageReport, type UsageReport, type Use } from "@bitbaum/adminkit/numbers";
import { sql } from "drizzle-orm";
import type { Db } from "../db";

/**
 * The counts the back office shows. Counts only: no title, no name, no
 * address, nothing sealed. `matters` and `settlement_rooms` keep what they are
 * about under their own keys, and nothing here opens one.
 */
async function rows(db: Db, query: Parameters<Db["execute"]>[0]): Promise<Record<string, unknown>[]> {
  return (await db.execute(query)).rows as Record<string, unknown>[];
}

const zurichDay = (column: string) => sql.raw(`to_char(${column} at time zone 'Europe/Zurich', 'YYYY-MM-DD')`);

export async function usage(db: Db, now = new Date()): Promise<UsageReport> {
  const since = new Date(now.getTime() - 100 * 86_400_000).toISOString();
  const [accounts, use] = await Promise.all([
    accountUsage(
      (text, params) => {
        if (params.length) throw new Error("accountUsage: unexpected parameters");
        return rows(db, sql.raw(text));
      },
      { who: false },
    ),
    rows(
      db,
      sql`select actor, day, what, count(*)::int as times from (
        select actor, ${zurichDay("at")} as day, 'Wrote in a matter' as what from events where kind = 'message' and actor <> 'agent' and at > ${since}::timestamptz
        union all
        select owner_sub, ${zurichDay("created_at")}, 'Opened a matter' from matters where created_at > ${since}::timestamptz
        union all
        select null, ${zurichDay("created_at")}, 'Opened a settlement room' from settlement_rooms where created_at > ${since}::timestamptz
      ) acts group by actor, day, what`,
    ),
  ]);
  return usageReport({ ...accounts, use: use.map((r) => ({ actor: r.actor as string | null, day: String(r.day), what: String(r.what), times: Number(r.times) }) satisfies Use) }, now);
}

export type DisputeCounts = {
  matters: Record<"open" | "waiting" | "closed", number>;
  /** Matters shared with an invited person. */
  shared: number;
  rooms: Record<"waiting_b" | "ready" | "proposed" | "settled" | "declined", number>;
};

export async function disputes(db: Db): Promise<DisputeCounts> {
  const [matters, rooms] = await Promise.all([
    rows(db, sql`select status, count(*)::int as n, (count(*) filter (where room_shared))::int as shared from matters group by status`),
    rows(db, sql`select status, count(*)::int as n from settlement_rooms group by status`),
  ]);
  const count = (list: Record<string, unknown>[], status: string) => Number(list.find((r) => r.status === status)?.n ?? 0);
  return {
    matters: { open: count(matters, "open"), waiting: count(matters, "waiting"), closed: count(matters, "closed") },
    shared: matters.reduce((sum, r) => sum + Number(r.shared), 0),
    rooms: {
      waiting_b: count(rooms, "waiting_b"),
      ready: count(rooms, "ready"),
      proposed: count(rooms, "proposed"),
      settled: count(rooms, "settled"),
      declined: count(rooms, "declined"),
    },
  };
}

/** Credentials waiting for a reviewer, and since when. */
export async function waitingReviews(db: Db): Promise<{ count: number; since: string | null }> {
  const [row] = await rows(db, sql`select count(*)::int as n, min(submitted_at) as since from credentials where status = 'pending'`);
  return { count: Number(row.n), since: row.since ? new Date(String(row.since)).toISOString() : null };
}
