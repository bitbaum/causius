import { formatDate } from "./case";
import { weekdayOf } from "./dates";

/**
 * What the plan panel shows, as plain functions so they can be tested.
 *
 * Found on the live site (6 Dec 2026): a task was added for 11 December while
 * the panel stayed on 6 December and said "Nothing planned for this date" right
 * after a 201. The panel looked at one day only; the person could not see what
 * they had just added, and undated items sat below a heading while the empty
 * message still showed above them.
 */

export interface PlanItem {
  id: string;
  kind: "deadline" | "task";
  due: string | null;
  status: "open" | "done";
  label: string;
  passed?: boolean;
}

/** Passed: recorded as passed, or dated before today (a legacy item recorded as open, or one that became past). */
export function isPassed(item: { due: string | null; passed?: boolean }, today: string | null): boolean {
  return item.passed === true || (!!item.due && !!today && item.due < today);
}

const byDate = (a: { due: string | null }, b: { due: string | null }) =>
  a.due && b.due ? a.due.localeCompare(b.due) : a.due ? -1 : b.due ? 1 : 0;

/**
 * Every item, split: what is ahead (dated first, earliest first, then
 * undated), what has passed (most recent first), and what is done (newest
 * first). The panel keeps the last two behind collapsed headings. A ticked
 * item stays listed (live, 7 Dec: ticking one made it vanish from every list);
 * unticking moves it back.
 */
export function allPlanned<T extends PlanItem>(items: readonly T[], today: string | null): { open: T[]; passed: T[]; done: T[] } {
  const live = items.filter((i) => i.status === "open");
  return {
    open: live.filter((i) => !isPassed(i, today)).sort(byDate),
    passed: live.filter((i) => isPassed(i, today)).sort((a, b) => byDate(b, a)),
    done: items.filter((i) => i.status === "done").sort((a, b) => byDate(b, a)),
  };
}

/** Days that get a dot in the calendar: open items ahead of today, never passed ones. */
export function openFutureDates(items: readonly PlanItem[], today: string | null): Set<string> {
  return new Set(items.filter((i) => i.status === "open" && i.due && !isPassed(i, today)).map((i) => i.due!));
}

/** Where the calendar goes after an item is added for `due`: that day, in its month. */
export function jumpTo(due: string | null, current: { selected: string; month: Date }): { selected: string; month: Date } {
  if (!due || !/^\d{4}-\d{2}-\d{2}$/.test(due)) return current;
  const [y, m] = due.split("-").map(Number) as [number, number];
  return { selected: due, month: new Date(y, m - 1, 1) };
}

/** What the day's list says when it is empty: never "nothing planned" while other things are. */
export function emptyDay(items: readonly PlanItem[], selected: string): { kind: "none" } | { kind: "others"; count: number } {
  const others = items.filter((i) => i.status === "open" && i.due !== selected).length;
  return others > 0 ? { kind: "others", count: others } : { kind: "none" };
}

/** "Fri 11 Dec": the true weekday of a date, from the calendar, in the reader's language. */
export function dayWithWeekday(iso: string, locale: string, formatted: string): string {
  return `${weekdayOf(iso, locale, "short")} ${formatted}`;
}

/** The next-due date of a matter's headline, with its weekday as the plan rows have it ("Fri 11 December 2026"). */
export function headlineDate(iso: string, locale: string): string {
  return dayWithWeekday(iso, locale, formatDate(iso, locale));
}
