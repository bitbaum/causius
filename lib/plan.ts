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

/** Everything still open, by date: dated items first, earliest first, then the ones with no date. */
export function allPlanned<T extends PlanItem>(items: readonly T[]): T[] {
  return items
    .filter((i) => i.status === "open")
    .sort((a, b) => (a.due && b.due ? a.due.localeCompare(b.due) : a.due ? -1 : b.due ? 1 : 0));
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
