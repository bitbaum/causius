import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const auth = vi.hoisted(() => vi.fn());
const reserve = vi.hoisted(() => vi.fn());
const release = vi.hoisted(() => vi.fn());
vi.mock("@/lib/auth", () => ({ auth }));
vi.mock("@/lib/db", () => ({ dbConfigured: () => true, getDb: () => "db" }));
vi.mock("@/lib/spend/ledger", () => ({ reserve, release }));

import { POST } from "./route";

const vendor = vi.fn();
const own = (vendorId: string) =>
  JSON.stringify({ vendor: vendorId, apiKey: "persons-own-key", model: "some-model" });

function take(fields: Record<string, string> = {}, headers: Record<string, string> = {}) {
  const form = new FormData();
  form.append("audio", new Blob(["sound"], { type: "audio/webm" }), "dictation.webm");
  form.append("locale", "de");
  for (const [k, v] of Object.entries(fields)) form.append(k, v);
  return POST(new Request("http://localhost/api/transcribe", { method: "POST", body: form, headers }));
}
const keyUsed = () => new Headers(vendor.mock.calls[0][1].headers).get("authorization");

beforeEach(() => {
  vi.stubGlobal("fetch", vendor);
  vi.stubEnv("GROQ_API_KEY", "causius-key");
  vi.spyOn(console, "info").mockImplementation(() => {});
  vendor.mockReset().mockImplementation(async () => Response.json({ text: " Guten Tag Causius " }));
  auth.mockReset().mockResolvedValue({ actorId: "user-1" });
  reserve.mockReset().mockResolvedValue(null);
  release.mockReset();
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("POST /api/transcribe: who pays for a take", () => {
  it("refuses a free account with 402 and calls no vendor", async () => {
    const res = await take();
    expect(res.status).toBe(402);
    expect(await res.json()).toEqual({ error: "subscribe_or_own_key" });
    expect(reserve).toHaveBeenCalledWith("db", "user-1", "transcribe", expect.any(Number));
    expect(vendor).not.toHaveBeenCalled();
  });

  it("refuses someone signed out the same way", async () => {
    auth.mockResolvedValue(null);
    expect((await take()).status).toBe(402);
    expect(vendor).not.toHaveBeenCalled();
  });

  it("serves a subscriber on Causius's key", async () => {
    reserve.mockResolvedValue("hold-1");
    const res = await take();
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ text: "Guten Tag Causius" });
    expect(vendor).toHaveBeenCalledTimes(1);
    expect(vendor.mock.calls[0][0]).toContain("api.groq.com");
    expect(keyUsed()).toBe("Bearer causius-key");
    expect(release).not.toHaveBeenCalled();
  });

  it("gives the money back when no vendor answered", async () => {
    reserve.mockResolvedValue("hold-1");
    vendor.mockImplementation(async () => new Response("down", { status: 500 }));
    expect((await take()).status).toBe(503);
    expect(release).toHaveBeenCalledWith("db", "hold-1");
  });

  it("serves a person's own Groq key on that key, even when Causius has none", async () => {
    vi.stubEnv("GROQ_API_KEY", "");
    const res = await take({ byok: own("groq") });
    expect(res.status).toBe(200);
    expect(keyUsed()).toBe("Bearer persons-own-key");
    expect(reserve).not.toHaveBeenCalled();
  });

  it("never falls back to Causius's key when the own key fails, even for a subscriber", async () => {
    reserve.mockResolvedValue("hold-1");
    vendor.mockImplementation(async () => new Response("invalid key", { status: 401 }));
    expect((await take({ byok: own("groq") })).status).toBe(503);
    expect(vendor).toHaveBeenCalled();
    for (const [, init] of vendor.mock.calls) {
      expect(new Headers(init.headers).get("authorization")).toBe("Bearer persons-own-key");
    }
    // Nor does it mark the vendor down for a paying account.
    vendor.mockImplementation(async () => Response.json({ text: "Guten Tag Causius" }));
    expect((await take()).status).toBe(200);
  });

  it.each([own("mistral"), own("https://evil.example"), "{bad", "null", '{"vendor":"groq"}'])(
    "a key that cannot transcribe opens nothing: %s",
    async (byok) => {
      expect((await take({ byok })).status).toBe(402);
      expect(vendor).not.toHaveBeenCalled();
    },
  );

  it("refuses an oversized upload before reading it", async () => {
    expect((await take({}, { "content-length": String(20 * 1024 * 1024) })).status).toBe(413);
  });
});
