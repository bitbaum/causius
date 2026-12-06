import { beforeEach, describe, expect, it } from "vitest";
import { forgetSearchBackend, searchBackend } from "./search-health";

type Search = NonNullable<Parameters<typeof searchBackend>[0]>["search"];
const answering: Search = async (query) => ({ status: "found", query, results: [{ title: "t", url: "https://example.org", snippet: "s" }] }) as never;
const empty: Search = async (query) => ({ status: "nothing", query, attempts: [] }) as never;
const dead: Search = async (query) => ({ status: "could_not_look", query, attempts: [] }) as never;

beforeEach(() => forgetSearchBackend());

describe("search backend probe", () => {
  it("says ok when a backend answers, even with no results, and down when none can be reached", async () => {
    expect(await searchBackend({ search: answering })).toBe("ok");
    forgetSearchBackend();
    expect(await searchBackend({ search: empty })).toBe("ok");
    forgetSearchBackend();
    expect(await searchBackend({ search: dead })).toBe("down");
    forgetSearchBackend();
    expect(await searchBackend({ search: async () => { throw new Error("boom"); } })).toBe("down");
  });

  it("asks once a minute, not once a request", async () => {
    let asked = 0;
    const counting: Search = async (query) => { asked++; return answering(query, {}) as never; };
    const t = 1_000_000;
    await Promise.all([searchBackend({ search: counting, now: t }), searchBackend({ search: counting, now: t })]);
    await searchBackend({ search: counting, now: t + 30_000 });
    expect(asked).toBe(1);
    await searchBackend({ search: counting, now: t + 61_000 });
    expect(asked).toBe(2);
  });
});
