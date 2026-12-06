import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { parseRoadmap, percentOf } from "./roadmap";

const FIXTURE = `# Roadmap

## Now

### Read {#read}

Some prose that is not an item.

- [x] one {#a}
- [x] two with [a link](https://example.org/x)
- [ ] three
- [ ] four

### Empty {#empty}

Nothing ticked or open here.

## Next

### Law {#law}

- [x] done
- [ ] open
`;

describe("parseRoadmap", () => {
  const r = parseRoadmap(FIXTURE);

  it("counts ticked and open items per section", () => {
    const read = r.sections.find((s) => s.id === "read")!;
    expect([read.done, read.total, read.percent]).toEqual([2, 4, 50]);
    expect(r.sections.find((s) => s.id === "law")).toMatchObject({ done: 1, total: 2, percent: 50, group: "Next" });
  });

  it("counts overall over every item", () => {
    expect([r.done, r.total, r.percent]).toEqual([3, 6, 50]);
  });

  it("leaves out a section with no items instead of showing 0%", () => {
    expect(r.sections.map((s) => s.id)).toEqual(["read", "law"]);
  });

  it("strips anchors and link markup from item text", () => {
    expect(r.sections[0]!.items.map((i) => i.text)).toEqual(["one", "two with a link", "three", "four"]);
  });

  it("has no percentage for an empty file", () => {
    expect(parseRoadmap("# Roadmap")).toEqual({ sections: [], done: 0, total: 0, percent: null });
    expect(percentOf(0, 0)).toBeNull();
    expect(percentOf(0, 3)).toBe(0);
  });
});

describe("the real ROADMAP.md", () => {
  it("has recorded progress above zero", () => {
    const r = parseRoadmap(readFileSync("ROADMAP.md", "utf8"));
    expect(r.total).toBeGreaterThan(20);
    expect(r.done).toBeGreaterThan(0);
    expect(r.percent).toBeGreaterThan(0);
  });
});
