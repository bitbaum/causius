import { readPolicy, type MoneyPolicy } from "@bitbaum/adminkit/spend";
import { eq } from "drizzle-orm";
import { schema, type Db } from "../db";

/**
 * THE OWNER'S MONEY RULE for Causius (`@bitbaum/adminkit/spend` does the sums):
 * somebody who pays nothing costs us CHF 0, and a customer's models cost at
 * most 30% of what they paid, net of fees and VAT.
 *
 * The owner may lower the 30% in the back office, never raise it. A loss
 * budget for people who do not pay is 0 until the owner sets one there.
 */
export const MAX_AI_SHARE = 30;
export const POLICY_RULES = { floorPercent: 100 - MAX_AI_SHARE } as const;
export const POLICY_KEY = "ai_money_policy";

const DEFAULT: MoneyPolicy = { keepPercent: POLICY_RULES.floorPercent, lossMicro: 0, perPersonMicro: 0, until: null };

/** Unset is the default; a damaged line is the package's stricter `NO_LOSS`. */
export function policyFrom(raw: string | null | undefined): MoneyPolicy {
  return raw ? readPolicy(raw, POLICY_RULES) : DEFAULT;
}

type Reader = Pick<Db, "select">;

export async function moneyPolicy(db: Reader): Promise<MoneyPolicy> {
  const [row] = await db.select({ value: schema.ownerSettings.value }).from(schema.ownerSettings).where(eq(schema.ownerSettings.key, POLICY_KEY));
  return policyFrom(row?.value);
}

export async function savePolicy(db: Db, line: string, by: string): Promise<void> {
  const set = { value: line, updatedBy: by, updatedAt: new Date() };
  await db.insert(schema.ownerSettings).values({ key: POLICY_KEY, ...set }).onConflictDoUpdate({ target: schema.ownerSettings.key, set });
}
