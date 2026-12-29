import { describe, expect, it } from "vitest";
import { openRoom, readRoomHash, type KeyStore } from "./settlement-access";

const ID = "3f0c2a52-0c53-4d1e-9b0a-6d5f0a8f7c11";

/** A server with one room: `keys` open it, `invite` can be claimed once for `claimedKey`. */
function server({ keys = [] as string[], invite = "", claimedKey = "own-key" }) {
  const calls: string[] = [];
  const fetchImpl = (async (url: string, init: RequestInit) => {
    const key = (init.headers as Record<string, string>)["X-Settlement-Token"]!;
    const claim = url.endsWith("/claim");
    calls.push(`${claim ? "claim" : "read"} ${key}`);
    if (claim && invite && key === invite) {
      invite = "";
      keys.push(claimedKey);
      return Response.json({ room: { id: ID }, partyBToken: claimedKey });
    }
    if (!claim && keys.includes(key)) return Response.json({ room: { id: ID } });
    return Response.json({ error: "not_found" }, { status: 404 });
  }) as unknown as typeof fetch;
  return { calls, fetchImpl };
}

function memory(): KeyStore {
  const kept = new Map<string, string>();
  return { getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => void kept.set(k, v) };
}

describe("opening a settlement room from its link", () => {
  it("reads both kinds of link", () => {
    expect(readRoomHash("#token=abc")).toEqual({ token: "abc", invite: "" });
    expect(readRoomHash("#invite=x%2By")).toEqual({ token: "", invite: "x+y" });
  });

  it("opens with a party's own key without claiming anything", async () => {
    const s = server({ keys: ["a-key"] });
    expect(await openRoom(ID, "#token=a-key", memory(), s.fetchImpl)).toMatchObject({ ok: true, token: "a-key", claimed: false });
    expect(s.calls).toEqual(["read a-key"]);
  });

  it("claims an invite, and the same mail opens the room again in this browser only", async () => {
    const s = server({ invite: "inv" });
    const store = memory();
    expect(await openRoom(ID, "#invite=inv", store, s.fetchImpl)).toMatchObject({ ok: true, token: "own-key", claimed: true });
    expect(await openRoom(ID, "#invite=inv", store, s.fetchImpl)).toMatchObject({ ok: true, token: "own-key", claimed: false });
    expect(await openRoom(ID, "#invite=inv", memory(), s.fetchImpl)).toEqual({ ok: false, error: "invite_used" });
  });

  it("claims once when the page mounts twice", async () => {
    const s = server({ invite: "inv" });
    const both = await Promise.all([openRoom(ID, "#invite=inv", null, s.fetchImpl), openRoom(ID, "#invite=inv", null, s.fetchImpl)]);
    expect(both.every((r) => r.ok)).toBe(true);
    expect(s.calls).toEqual(["claim inv"]);
  });

  it("claims an older `#token=` link that was Party B's", async () => {
    const s = server({ invite: "old" });
    expect(await openRoom(ID, "#token=old", memory(), s.fetchImpl)).toMatchObject({ ok: true, token: "own-key", claimed: true });
  });

  it("does not spend the link when the network fails, and says what is missing", async () => {
    const calls: string[] = [];
    const down = (async (url: string) => {
      calls.push(url);
      throw new Error("offline");
    }) as unknown as typeof fetch;
    expect(await openRoom(ID, "#token=old", memory(), down)).toEqual({ ok: false, error: "offline" });
    expect(calls).toHaveLength(1);
    expect(await openRoom(ID, "", memory(), down)).toEqual({ ok: false, error: "missing" });
  });
});
