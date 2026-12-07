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

describe("two dates in one sentence, German ordinals (item 6)", () => {
  const SENTENCE = "Senden Sie uns bitte bis 1. Dezember 2026 Fotos des Schadens und bis 15. Dezember 2026 die Reparaturofferte.";
  const INSURER = `Sehr geehrte Frau Muster\nWir haben Ihre Schadenmeldung erhalten. ${SENTENCE} Für Fragen stehen wir gerne zur Verfügung.\nFreundliche Grüsse`;
  it("finds the next deadline when the model gave none, and the sentence that states both", async () => {
    const c = await analyse(INSURER, {
      deadline: null,
      dates: [
        { date: "2026-12-01", kind: "deadline", quote: SENTENCE },
        { date: "2026-12-15", kind: "deadline", quote: SENTENCE },
      ],
    });
    expect(c.deadline).toBe("2026-12-15");
    expect(c.deadlineQuote).toBe(SENTENCE);
    expect(c.passedDeadlines).toEqual([{ date: "2026-12-01", quote: SENTENCE }]);
  });

  it("gives the landlord letter's deadline its sentence, across a German ordinal date", async () => {
    const hearing = "Die Schlichtungsverhandlung findet am 15. Januar 2027 um 9 Uhr statt.";
    const letter = `Sehr geehrte Frau Muster\nGemäss Art. 2 Abs. 1 der Verordnung laden wir Sie ein. ${hearing} Bitte bringen Sie den Mietvertrag mit.\nFreundliche Grüsse`;
    const c = await analyse(letter, { deadline: "2027-01-15" });
    expect(c.deadline).toBe("2027-01-15");
    expect(c.deadlineQuote).toBe(hearing);
  });
});
