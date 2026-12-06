/**
 * Deadline rules from Solon: the interface Causius will use, and nothing else.
 *
 * Solon today serves provisions (text, `sourceUrl`, `contentSha256`, in-force
 * dates; see ./solon.ts) but has NO deadline-rule API: nothing that says "a
 * reply to this kind of decision is due within 30 days of notification, under
 * this article". Until it does, no rule can be named, and Causius does not
 * guess one from a model's memory of the law: a wrong "From the law" label on
 * a deadline is worse than no label. So `findDeadlineRule` returns null and the
 * UI shows the law kind only when it returns data. What Causius needs from
 * Solon is written down in docs/solon-deadline-rules.md.
 */

/** What a deadline period is counted in. */
export type RulePeriod = { amount: number; unit: "day" | "week" | "month" | "year" };

/** The event the period starts from, in words a person recognises. */
export type RuleTrigger = "notification" | "receipt" | "decision" | "publication" | "other";

export interface DeadlineRule {
  /** Solon's stable identifier of the rule. */
  ruleId: string;
  period: RulePeriod;
  trigger: RuleTrigger;
  /** The publisher's page for the provision the rule is read from. Required: no link, no rule. */
  sourceUrl: string;
  /** sha256 of the bytes Solon read the rule from, so the text can be checked against its publisher. */
  contentSha256: string;
}

/** What is asked: the kind of decision and the place, never anything about the person. */
export interface DeadlineRuleQuery {
  /** Jurisdiction code as in lib/jurisdictions.ts, e.g. "CH-ZH". */
  jurisdiction: string;
  /** The kind of decision or demand, e.g. "tenancy-termination". */
  matter: string;
  /** YYYY-MM-DD: the day the rule must be in force on. */
  day: string;
}

/** A rule is usable only with a link a person can open and a hash to check it by. */
export function isSourcedRule(rule: unknown): rule is DeadlineRule {
  if (!rule || typeof rule !== "object") return false;
  const r = rule as Partial<DeadlineRule>;
  let https = false;
  try {
    https = typeof r.sourceUrl === "string" && new URL(r.sourceUrl).protocol === "https:";
  } catch {
    https = false;
  }
  return (
    https &&
    typeof r.ruleId === "string" &&
    r.ruleId.trim() !== "" &&
    typeof r.contentSha256 === "string" &&
    /^[0-9a-f]{64}$/i.test(r.contentSha256) &&
    !!r.period &&
    Number.isInteger(r.period.amount) &&
    r.period.amount > 0 &&
    typeof r.trigger === "string"
  );
}

/**
 * The rule Solon holds for this kind of decision, or null. Always null today:
 * Solon has no endpoint for it. When it does, this is the one place that calls
 * it, and whatever it returns passes `isSourcedRule` or is dropped.
 */
export async function findDeadlineRule(query: DeadlineRuleQuery): Promise<DeadlineRule | null> {
  void query; // no endpoint to ask yet
  return null;
}
