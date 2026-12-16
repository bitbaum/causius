import { describe, expect, it } from "vitest";
import { POST } from "./route";

describe("POST /api/settlement", () => {
  it("rejects malformed JSON with 400", async () => {
    const req = new Request("http://localhost/api/settlement", {
      method: "POST",
      body: "{bad",
      headers: { "Content-Type": "application/json" },
    });
    const res = await POST(req);
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: "bad_request" });
  });

  it("rejects empty party statements with 400 empty", async () => {
    const req = new Request("http://localhost/api/settlement", {
      method: "POST",
      body: JSON.stringify({ partyAFacts: "too short", partyBFacts: "short" }),
      headers: { "Content-Type": "application/json" },
    });
    const res = await POST(req);
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: "empty" });
  });
});
