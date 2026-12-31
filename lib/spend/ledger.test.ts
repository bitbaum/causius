import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { writePolicy } from "@bitbaum/adminkit/spend";
import { schema, type Db } from "../db";
import { testDb } from "../test/db";
import { moneyReport, netPaidMicro, release, reserve } from "./ledger";
import { MAX_AI_SHARE, moneyPolicy, policyFrom, savePolicy } from "./policy";
import { takeCostMicro } from "./price";

const NOW = new Date("2026-12-31T12:00:00Z");
const day = (n: number) => new Date(NOW.getTime() + n * 86_400_000);
const CHF = 1_000_000;
let db: Db;
let close: () => Promise<void>;
beforeEach(async () => ({ db, close } = await testDb()));
afterEach(() => close());

/** CHF 10 gross, CHF 1 fees and VAT: CHF 9 net, for thirty days of which ten have passed. */
const pay = (sub: string, over: Partial<typeof schema.customerPayments.$inferInsert> = {}) =>
  db.insert(schema.customerPayments).values({ id: `pay-${sub}`, sub, grossMicro: 10 * CHF, feesMicro: 0.3 * CHF, vatMicro: 0.7 * CHF, coversFrom: day(-10), coversUntil: day(20), ...over });

describe("a call that costs money", () => {
  it("never runs for somebody who pays nothing", async () => {
    expect(await reserve(db, "free", "transcribe", 1, NOW)).toBeNull();
    expect(await db.select().from(schema.aiSpend)).toEqual([]);
  });

  it("runs for a customer up to 30% of what they paid net, and not a millionth more", async () => {
    await pay("a");
    expect(await netPaidMicro(db, "a", NOW)).toBe(9 * CHF);
    expect(await reserve(db, "a", "transcribe", 2.7 * CHF + 1, NOW)).toBeNull();
    expect(await reserve(db, "a", "transcribe", 2.7 * CHF, NOW)).not.toBeNull();
    expect(await reserve(db, "a", "transcribe", 1, NOW)).toBeNull();
  });

  it("two at once cannot both take the last of the room", async () => {
    await pay("a");
    const got = await Promise.all([reserve(db, "a", "x", 2 * CHF, NOW), reserve(db, "a", "x", 2 * CHF, NOW)]);
    expect(got.filter(Boolean)).toHaveLength(1);
  });

  it("gives released money back, and forgets spend after thirty days", async () => {
    await pay("a");
    const id = await reserve(db, "a", "x", 2.7 * CHF, NOW);
    await release(db, id!);
    expect(await reserve(db, "a", "x", 2.7 * CHF, NOW)).not.toBeNull();
    await pay("b", { coversFrom: day(-40), coversUntil: day(325) });
    await db.insert(schema.aiSpend).values({ id: crypto.randomUUID(), sub: "b", source: "paid", kind: "x", micro: 9 * CHF, createdAt: day(-31) });
    expect(await reserve(db, "b", "x", 1, NOW)).not.toBeNull();
  });

  it("does not run on a payment that was refunded, has ended or has not begun", async () => {
    await pay("refunded", { refundedAt: day(-1) });
    await pay("ended", { coversFrom: day(-40), coversUntil: day(-10) });
    await pay("later", { coversFrom: day(1), coversUntil: day(31) });
    for (const sub of ["refunded", "ended", "later"]) expect(await reserve(db, sub, "x", 1, NOW), sub).toBeNull();
  });

  it("counts a year paid at once as thirty days of it", async () => {
    await pay("year", { coversFrom: day(0), coversUntil: day(360) });
    expect(await netPaidMicro(db, "year", NOW)).toBe(0.75 * CHF);
  });

  it("refuses a cost that is no cost", async () => {
    await expect(reserve(db, "a", "x", 0, NOW)).rejects.toThrow();
    await expect(reserve(db, "a", "x", -5, NOW)).rejects.toThrow();
  });
});

describe("the owner's policy", () => {
  it("starts at the 30% ceiling with no loss, and no stored line can go above it", async () => {
    expect(await moneyPolicy(db)).toEqual({ keepPercent: 100 - MAX_AI_SHARE, lossMicro: 0, perPersonMicro: 0, until: null });
    const greedy = policyFrom(writePolicy({ keepPercent: 20, lossMicro: 0, perPersonMicro: 0, until: null }));
    expect(greedy.keepPercent).toBeGreaterThanOrEqual(100 - MAX_AI_SHARE);
    expect(policyFrom("{broken").lossMicro).toBe(0);
  });

  it("a loss budget the owner set is shared, capped per person and ends by itself", async () => {
    await savePolicy(db, writePolicy({ keepPercent: 80, lossMicro: 3 * CHF, perPersonMicro: 2 * CHF, until: "2027-01-15" }), "owner");
    expect(await reserve(db, "f1", "x", 2 * CHF, NOW)).not.toBeNull();
    expect(await reserve(db, "f1", "x", 1, NOW)).toBeNull();
    expect(await reserve(db, "f2", "x", 1.5 * CHF, NOW)).toBeNull();
    expect(await reserve(db, "f2", "x", 1 * CHF, NOW)).not.toBeNull();
    expect(await reserve(db, "f3", "x", 1, day(16))).toBeNull();
    const report = await moneyReport(db, NOW);
    expect(report).toMatchObject({ lossAiMicro: 3 * CHF, paidAiMicro: 0, netMicro: 0, payingNow: 0 });
  });
});

it("reports revenue, AI cost, cap and margin per customer", async () => {
  await pay("a");
  await reserve(db, "a", "x", 1 * CHF, NOW);
  const report = await moneyReport(db, new Date(NOW.getTime() + 1));
  expect(report.payingNow).toBe(1);
  expect(report.paidAiMicro).toBe(1 * CHF);
  const [a] = report.customers;
  expect(a).toMatchObject({ sub: "a", aiMicro: 1 * CHF, capMicro: 2.7 * CHF });
  // Ten of thirty days earned.
  expect(a.netMicro).toBeCloseTo(3 * CHF, -1);
  expect(a.marginMicro).toBe(a.netMicro - a.aiMicro);
});

it("prices a take at no less than the vendor's ten seconds", () => {
  expect(takeCostMicro(1)).toBe(309);
  expect(takeCostMicro(3_600_000)).toBe(111_000);
});
