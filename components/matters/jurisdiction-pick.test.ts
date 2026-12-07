import { describe, expect, it } from "vitest";
import { patchJurisdiction, pickJurisdiction, type PickState } from "./jurisdiction-pick";

const run = async (status: number) => {
  const states: PickState[] = [];
  const calls: Array<{ url: string; body: string }> = [];
  const fetchImpl = (async (url: string, init: RequestInit) => {
    calls.push({ url, body: String(init.body) });
    return Response.json(status === 200 ? {} : { error: "boom" }, { status });
  }) as typeof fetch;
  let refreshed = 0;
  await pickJurisdiction({
    previous: "",
    value: "CH-ZH",
    save: (v) => patchJurisdiction("/api/matters/m", v, fetchImpl),
    set: (s) => states.push(s),
    refresh: async () => void refreshed++,
  });
  return { states, calls, refreshed };
};

describe("jurisdiction picker", () => {
  it("shows the pick at once, saves with the field busy, then settles and refreshes", async () => {
    const { states, calls, refreshed } = await run(200);
    expect(states).toEqual([
      { value: "CH-ZH", saving: true, error: null },
      { value: "CH-ZH", saving: false, error: null },
    ]);
    expect(calls).toEqual([{ url: "/api/matters/m", body: JSON.stringify({ jurisdiction: "CH-ZH" }) }]);
    expect(refreshed).toBe(1);
  });

  it("reverts on a 500 and says why, without refreshing", async () => {
    const { states, refreshed } = await run(500);
    expect(states[0]).toEqual({ value: "CH-ZH", saving: true, error: null });
    expect(states.at(-1)).toEqual({ value: "", saving: false, error: "boom" });
    expect(refreshed).toBe(0);
  });

  it("sends null to clear the jurisdiction, and reverts when offline", async () => {
    let body = "";
    await patchJurisdiction("/x", "", (async (_u: string, init: RequestInit) => ((body = String(init.body)), Response.json({}))) as typeof fetch);
    expect(body).toBe('{"jurisdiction":null}');
    expect(await patchJurisdiction("/x", "CH", (async () => Promise.reject(new Error("net"))) as typeof fetch)).toEqual({ ok: false, error: "offline" });
  });
});
