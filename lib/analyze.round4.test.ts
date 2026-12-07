import { describe, expect, it } from "vitest";
import { AnalyzeRequestSchema, analyzeLetter } from "./analyze";

/** Dogfood round 4: the quick check. Fresh synthetic letters, a scripted vendor, no real model. */
const env = { GROQ_API_KEY: "k" };
const TODAY = "2026-12-07";
const request = (over: Record<string, unknown> = {}) => AnalyzeRequestSchema.parse({ text: "Sehr geehrte Frau Muster", ...over });
function vendor(content: string) {
  const impl: typeof fetch = async () => Response.json({ choices: [{ message: { role: "assistant", content } }] });
  return { impl };
}
const analyse = async (letter: string, reply: Record<string, unknown>, locale = "en") => {
  const out = await analyzeLetter(request({ text: letter, locale }), { env, fetchImpl: vendor(JSON.stringify({ title: "Letter", ...reply })).impl, today: TODAY });
  if (!out.ok) throw new Error(out.error);
  return out.case;
};

describe("the reply's letter head is dated today (item 3)", () => {
  it("never the deadline", async () => {
    const letter = "Sehr geehrte Frau Muster\nBitte antworten Sie bis 11. Dezember 2026.\nFreundliche Grüsse";
    const text = "Zürich, 11. Dezember 2026\n\nSehr geehrte Damen und Herren\n\nIch antworte bis 11. Dezember 2026.\n\nVielen Dank; gerne bespreche ich das auch in einem kurzen Telefonat.\n\nFreundliche Grüsse";
    const c = await analyse(letter, { draftReply: { lang: "de", label: "Deutsch", text } });
    expect(c.draftReply!.text).toContain("Zürich, 7. Dezember 2026\n");
    expect(c.draftReply!.text).toContain("Ich antworte bis 11. Dezember 2026.");
  });
});
