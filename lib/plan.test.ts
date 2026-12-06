import { describe, expect, it } from "vitest";
import { allPlanned, dayWithWeekday, emptyDay, jumpTo, type PlanItem } from "./plan";

const item = (id: string, due: string | null, extra: Partial<PlanItem> = {}): PlanItem => ({ id, kind: "task", due, status: "open", label: id, ...extra });

describe("the plan panel", () => {
  it("jumps to the day of a new item, in its month", () => {
    const start = { selected: "2026-12-06", month: new Date(2026, 11, 1) };
    expect(jumpTo("2026-12-11", start)).toEqual({ selected: "2026-12-11", month: new Date(2026, 11, 1) });
    expect(jumpTo("2027-01-05", start)).toEqual({ selected: "2027-01-05", month: new Date(2027, 0, 1) });
    // No date: where the person is stays.
    expect(jumpTo(null, start)).toBe(start);
  });

  it("lists everything open by date with undated last, and leaves done items out", () => {
    const list = allPlanned([item("c", null), item("b", "2026-12-11"), item("a", "2026-12-03", { passed: true }), item("d", "2026-12-01", { status: "done" })]);
    expect(list.map((i) => i.id)).toEqual(["a", "b", "c"]);
  });

  it("never says nothing is planned while an undated or later item is", () => {
    const items = [item("u", null), item("later", "2026-12-11")];
    expect(emptyDay(items, "2026-12-06")).toEqual({ kind: "others", count: 2 });
    expect(emptyDay([item("u", null)], "2026-12-06")).toEqual({ kind: "others", count: 1 });
    expect(emptyDay([item("here", "2026-12-06")], "2026-12-06")).toEqual({ kind: "none" });
    expect(emptyDay([], "2026-12-06")).toEqual({ kind: "none" });
  });

  it("names the true weekday", () => {
    expect(dayWithWeekday("2026-12-11", "en", "11 Dec 2026")).toBe("Fri 11 Dec 2026");
  });
});
