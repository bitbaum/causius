import { describe, expect, it } from "vitest";
import { allPlanned, dayWithWeekday, emptyDay, headlineDate, isPassed, jumpTo, openFutureDates, type PlanItem } from "./plan";

const item = (id: string, due: string | null, extra: Partial<PlanItem> = {}): PlanItem => ({ id, kind: "task", due, status: "open", label: id, ...extra });

describe("the plan panel", () => {
  it("jumps to the day of a new item, in its month", () => {
    const start = { selected: "2026-12-06", month: new Date(2026, 11, 1) };
    expect(jumpTo("2026-12-11", start)).toEqual({ selected: "2026-12-11", month: new Date(2026, 11, 1) });
    expect(jumpTo("2027-01-05", start)).toEqual({ selected: "2027-01-05", month: new Date(2027, 0, 1) });
    // No date: where the person is stays.
    expect(jumpTo(null, start)).toBe(start);
  });

  it("lists what is open by date with undated last, groups passed ones apart, and done ones in their own group", () => {
    const { open, passed } = allPlanned(
      [item("c", null), item("b", "2026-12-11"), item("a", "2026-12-03", { passed: true }), item("d", "2026-12-01", { status: "done" }), item("legacy", "2026-12-02")],
      "2026-12-06",
    );
    expect(open.map((i) => i.id)).toEqual(["b", "c"]);
    // Flagged when recorded, or past by the date alone (a legacy item recorded as open): most recent first.
    expect(passed.map((i) => i.id)).toEqual(["a", "legacy"]);
  });

  it("knows what has passed: the flag, or a date before today", () => {
    expect(isPassed(item("x", "2026-12-05"), "2026-12-06")).toBe(true);
    expect(isPassed(item("x", "2026-12-06"), "2026-12-06")).toBe(false);
    expect(isPassed(item("x", "2026-12-20", { passed: true }), "2026-12-06")).toBe(true);
    expect(isPassed(item("x", null), "2026-12-06")).toBe(false);
  });

  it("marks calendar dots only for open items that are not passed", () => {
    const dots = openFutureDates([item("a", "2026-12-03"), item("b", "2026-12-11"), item("c", "2026-12-12", { status: "done" }), item("d", "2026-12-13", { passed: true })], "2026-12-06");
    expect([...dots]).toEqual(["2026-12-11"]);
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

describe("done items (round 3, item 6)", () => {
  it("keeps a ticked item listed, in a Done group, newest first, and moves it back when unticked", () => {
    const items = [item("a", "2026-12-03"), item("b", "2026-12-07", { status: "done" }), item("c", "2026-12-11"), item("d", "2026-12-01", { status: "done" })];
    const planned = allPlanned(items, "2026-12-07");
    expect(planned.done.map((i) => i.id)).toEqual(["b", "d"]);
    expect(planned.open.map((i) => i.id)).toEqual(["c"]);
    expect(planned.passed.map((i) => i.id)).toEqual(["a"]);
    const unticked = allPlanned(items.map((i) => (i.id === "b" ? { ...i, status: "open" as const } : i)), "2026-12-07");
    expect(unticked.done.map((i) => i.id)).toEqual(["d"]);
    expect(unticked.open.map((i) => i.id)).toEqual(["b", "c"]);
  });
});

describe("the headline date (round 3, item 7)", () => {
  it("carries the weekday, like the plan rows", () => {
    expect(headlineDate("2026-12-11", "en")).toBe("Fri 11 December 2026");
    expect(headlineDate("2026-12-11", "de")).toMatch(/^Fr\.? 11\. Dezember 2026$/);
  });
});
