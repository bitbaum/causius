import { randomUUID } from "node:crypto";
import { aiRoute, paidBudget } from "@bitbaum/adminkit/spend";
import { and, eq, gt, isNull, lte, sql } from "drizzle-orm";
import { schema, type Db } from "../db";
import { moneyPolicy } from "./policy";

/**
 * What customers paid, what their model calls cost us, and the one question
 * before a call that costs money: is there room for it?
 *
 * Amounts are millionths of a franc. The window is thirty days.
 */
export const WINDOW_DAYS = 30;
const DAY = 86_400_000;
const { aiSpend, customerPayments } = schema;

type Payment = typeof customerPayments.$inferSelect;
export const netOf = (p: Pick<Payment, "grossMicro" | "feesMicro" | "vatMicro">) => Math.max(0, p.grossMicro - p.feesMicro - p.vatMicro);

/** What a payment brings per thirty days: a year paid at once counts a twelfth or so, a week counts once. */
function perWindow(p: Payment): number {
  const days = (p.coversUntil.getTime() - p.coversFrom.getTime()) / DAY;
  return days > 0 ? Math.floor(netOf(p) * Math.min(1, WINDOW_DAYS / days)) : 0;
}

/** The part of a payment earned between two moments. */
function earned(p: Payment, from: Date, to: Date): number {
  const whole = p.coversUntil.getTime() - p.coversFrom.getTime();
  const inside = Math.min(p.coversUntil.getTime(), to.getTime()) - Math.max(p.coversFrom.getTime(), from.getTime());
  return whole > 0 && inside > 0 ? Math.floor(netOf(p) * (inside / whole)) : 0;
}

type Reader = Pick<Db, "select">;

/** What this account pays now, net, per thirty days. 0: they pay nothing. */
export async function netPaidMicro(db: Reader, sub: string, now = new Date()): Promise<number> {
  const rows = await db
    .select()
    .from(customerPayments)
    .where(and(eq(customerPayments.sub, sub), isNull(customerPayments.refundedAt), lte(customerPayments.coversFrom, now), gt(customerPayments.coversUntil, now)));
  return rows.reduce((sum, p) => sum + perWindow(p), 0);
}

/**
 * Take the money for one call before making it, or null when the call may not
 * be made. `micro` is the most the call can cost.
 *
 * One lock for all reservations: two calls at once cannot both take the last
 * of the same room, and the loss budget is shared by everybody. The row is
 * written as spent, so a process that dies leaves the cost counted.
 */
export async function reserve(db: Db, sub: string, kind: string, micro: number, now = new Date()): Promise<string | null> {
  if (!Number.isSafeInteger(micro) || micro <= 0) throw new Error("spend: a call's cost must be a positive whole number");
  return db.transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext('causius.ai_spend'))`);
    const since = new Date(now.getTime() - WINDOW_DAYS * DAY);
    const [spent] = await tx
      .select({
        mine: sql<string>`coalesce(sum(${aiSpend.micro}) filter (where ${aiSpend.sub} = ${sub}), 0)`,
        loss: sql<string>`coalesce(sum(${aiSpend.micro}) filter (where ${aiSpend.source} = 'subsidised'), 0)`,
      })
      .from(aiSpend)
      .where(and(eq(aiSpend.state, "spent"), gt(aiSpend.createdAt, since)));
    const { route, roomMicro } = aiRoute(
      await moneyPolicy(tx),
      { ownKey: false, signedIn: true, paidMicro: await netPaidMicro(tx, sub, now), spentMicro: Number(spent.mine), lossSpentMicro: Number(spent.loss) },
      now,
    );
    if ((route !== "paid" && route !== "subsidised") || roomMicro < micro) return null;
    const id = randomUUID();
    await tx.insert(aiSpend).values({ id, sub, source: route, kind, micro, createdAt: now });
    return id;
  });
}

/** The call was not made or not billed: its money is free again. */
export async function release(db: Db, id: string): Promise<void> {
  await db.update(aiSpend).set({ state: "released" }).where(eq(aiSpend.id, id));
}

export type CustomerLine = {
  sub: string;
  /** Earned in the window, net of fees and VAT. */
  netMicro: number;
  aiMicro: number;
  /** The most their models may cost now. */
  capMicro: number;
  marginMicro: number;
};
export type MoneyReport = { customers: CustomerLine[]; netMicro: number; paidAiMicro: number; lossAiMicro: number; payingNow: number };

/** Revenue against model cost per account over the window, dearest first. Account ids only. */
export async function moneyReport(db: Db, now = new Date()): Promise<MoneyReport> {
  const since = new Date(now.getTime() - WINDOW_DAYS * DAY);
  const [policy, payments, spend] = await Promise.all([
    moneyPolicy(db),
    db.select().from(customerPayments).where(and(isNull(customerPayments.refundedAt), gt(customerPayments.coversUntil, since), lte(customerPayments.coversFrom, now))),
    db
      .select({ sub: aiSpend.sub, source: aiSpend.source, micro: sql<string>`sum(${aiSpend.micro})` })
      .from(aiSpend)
      .where(and(eq(aiSpend.state, "spent"), gt(aiSpend.createdAt, since)))
      .groupBy(aiSpend.sub, aiSpend.source),
  ]);
  const lines = new Map<string, { net: number; ai: number; pays: number }>();
  const line = (sub: string) => {
    const at = lines.get(sub) ?? { net: 0, ai: 0, pays: 0 };
    lines.set(sub, at);
    return at;
  };
  for (const p of payments) {
    const at = line(p.sub);
    at.net += earned(p, since, now);
    if (p.coversUntil > now) at.pays += perWindow(p);
  }
  for (const s of spend) line(s.sub).ai += Number(s.micro);
  const customers = [...lines]
    .map(([sub, l]) => ({ sub, netMicro: l.net, aiMicro: l.ai, capMicro: paidBudget(policy, l.pays), marginMicro: l.net - l.ai }))
    .sort((a, b) => b.aiMicro - a.aiMicro || b.netMicro - a.netMicro);
  const from = (source: string) => spend.filter((s) => s.source === source).reduce((sum, s) => sum + Number(s.micro), 0);
  return {
    customers,
    netMicro: customers.reduce((sum, c) => sum + c.netMicro, 0),
    paidAiMicro: from("paid"),
    lossAiMicro: from("subsidised"),
    payingNow: [...lines.values()].filter((l) => l.pays > 0).length,
  };
}
