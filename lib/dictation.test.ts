import { afterEach, describe, expect, it, vi } from "vitest";
import { sendTake } from "./dictation";

const audio = new Blob(["sound"], { type: "audio/webm" });
const key = (vendor: string) => ({ vendor, apiKey: "persons-own-key", model: "m" }) as Parameters<typeof sendTake>[2];
function answer(body: unknown, status = 200) {
  const call = vi.fn(async (...args: [string, RequestInit]) => {
    void args;
    return Response.json(body, { status });
  });
  vi.stubGlobal("fetch", call);
  return { call, form: () => call.mock.calls[0][1].body as FormData };
}
afterEach(() => vi.unstubAllGlobals());

describe("sendTake", () => {
  it("sends a Groq key, and never another vendor's", async () => {
    const groq = answer({ text: " Hallo " });
    expect(await sendTake(audio, "de", key("groq"))).toBe("Hallo");
    expect(JSON.parse(String(groq.form().get("byok")))).toEqual(key("groq"));
    expect(groq.form().get("locale")).toBe("de");
    const other = answer({ text: "Hallo" });
    await sendTake(audio, "de", key("mistral"));
    expect(other.form().get("byok")).toBeNull();
  });

  it("a 402 is the gate, not a failure to retry", async () => {
    answer({ error: "subscribe_or_own_key" }, 402);
    expect(await sendTake(audio, "de", null)).toBeNull();
  });

  it("any other failure is thrown with its status", async () => {
    answer({ error: "busy" }, 503);
    await expect(sendTake(audio, "de", null)).rejects.toMatchObject({ status: 503 });
  });
});
