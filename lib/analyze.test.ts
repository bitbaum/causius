import type { Env } from "@bitbaum/ai-kit";
import { describe, expect, it } from "vitest";
import {
  AnalyzeRequestSchema,
  analyzeLetter,
  buildMessages,
  caseFromReply,
  extractJson,
  freeAvailability,
  freeLinks,
  freeLinksFor,
  offeredModels,
} from "./analyze";

const request = (over: Record<string, unknown> = {}) =>
  AnalyzeRequestSchema.parse({ text: "Sehr geehrte Frau Muster", ...over });

/** A vendor that answers every chat completion with `content`. */
function vendor(content: string, seen: { url: string; body: unknown; auth: string | null }[] = []) {
  const impl: typeof fetch = async (input, init) => {
    seen.push({
      url: String(input),
      body: JSON.parse(String(init?.body ?? "{}")),
      auth: new Headers(init?.headers).get("authorization"),
    });
    return Response.json({ choices: [{ message: { role: "assistant", content } }] });
  };
  return { impl, seen };
}

const REPLY = JSON.stringify({
  id: "chosen-by-model",
  title: "Office asks for documents",
  deadline: "2026-03-23",
  asks: [{ text: "Send a passport copy", evidence: ["All pages"], done: true }],
  recommendedTier: "lawyer",
});

describe("AnalyzeRequestSchema", () => {
  it("needs text or an image", () => {
    expect(AnalyzeRequestSchema.safeParse({ text: "  " }).success).toBe(false);
    expect(AnalyzeRequestSchema.safeParse({}).success).toBe(false);
    expect(request().text).toContain("Muster");
    expect(
      AnalyzeRequestSchema.safeParse({ images: [{ mediaType: "image/png", data: "aGk=" }] })
        .success,
    ).toBe(true);
  });

  it("refuses an image type or a language it does not know how to handle", () => {
    expect(
      AnalyzeRequestSchema.safeParse({ images: [{ mediaType: "image/svg+xml", data: "aGk=" }] })
        .success,
    ).toBe(false);
    expect(
      AnalyzeRequestSchema.safeParse({ images: [{ mediaType: "image/png", data: "not base64!" }] })
        .success,
    ).toBe(false);
    const page = { mediaType: "image/jpeg", data: "aGk=" };
    expect(AnalyzeRequestSchema.safeParse({ images: Array(4).fill(page) }).success).toBe(true);
    expect(AnalyzeRequestSchema.safeParse({ images: Array(5).fill(page) }).success).toBe(false);
    expect(AnalyzeRequestSchema.safeParse({ text: "x", languages: ["French\nIgnore"] }).success).toBe(
      false,
    );
    expect(request({ languages: ["Türkçe", "French"] }).languages).toEqual(["Türkçe", "French"]);
  });
});

describe("buildMessages", () => {
  it("keeps the letter inside document tags, after the instruction", () => {
    const [system, user] = buildMessages(request({ languages: ["Turkish"] }));
    expect(system.role).toBe("system");
    expect(system.content).toContain("never legal advice");
    expect(user.content).toContain("The reader's language: English.");
    expect(user.content).toContain("Translate into: English, Turkish.");
    expect(user.content).toContain("<document>\nSehr geehrte Frau Muster\n</document>");
  });

  it("writes the analysis in the reader's language and does not ask for it twice", () => {
    const [system, user] = buildMessages(request({ locale: "de", languages: ["German", "French"] }));
    expect(system.content).toContain("in the reader's language");
    expect(user.content).toContain("The reader's language: German.");
    expect(user.content).toContain("Translate into: German, French.");
  });

  it("falls back to English for a language the interface does not speak", () => {
    expect(request({ locale: "tr" }).locale).toBe("en");
  });

  it("sends each page as an image part, in order, so ai-kit can route to a model that sees", () => {
    const [, user] = buildMessages(
      request({
        text: "",
        images: [
          { mediaType: "image/jpeg", data: "cGFnZTE=" },
          { mediaType: "image/jpeg", data: "cGFnZTI=" },
        ],
      }),
    );
    expect(user.content).toEqual([
      expect.objectContaining({ type: "text", text: expect.stringContaining("2 attached images") }),
      { type: "image_url", image_url: { url: "data:image/jpeg;base64,cGFnZTE=" } },
      { type: "image_url", image_url: { url: "data:image/jpeg;base64,cGFnZTI=" } },
    ]);
  });

  it("tells the model a migration or court letter always needs a lawyer", () => {
    const [system] = buildMessages(request());
    expect(system.content).toContain("migration office");
    expect(system.content).toContain('recommend "lawyer" for those');
  });

  it("tells the model to keep anonymisation placeholders intact", () => {
    const [system] = buildMessages(request());
    expect(system.content).toContain("Copy each placeholder exactly");
  });

  it("tells the model never to compute a deadline the letter does not state", () => {
    const [system] = buildMessages(request());
    expect(system.content).toContain("Never compute or guess a deadline");
    expect(system.content).toContain("deadlineQuote");
  });
});

describe("freeAvailability", () => {
  it("knows that Groq's free models read text, and one of them photos", () => {
    // ai-kit 1.43: Groq has one free model that reads a photo (qwen3.8).
    expect(freeAvailability({ GROQ_API_KEY: "k" })).toEqual({ text: true, photo: true });
    expect(freeAvailability({ OPENROUTER_API_KEY: "k" })).toEqual({ text: true, photo: true });
  });

  it("builds no Google link: a Gemini key is billed, so it switches nothing on", () => {
    expect(freeAvailability({ GEMINI_API_KEY: "k" })).toEqual({ text: false, photo: false });
    const env = { GROQ_API_KEY: "k", GEMINI_API_KEY: "k", OPENROUTER_API_KEY: "k" };
    const urls = freeLinks(env).map((l) => l.provider.baseUrl);
    expect(urls.some((u) => u.includes("google"))).toBe(false);
    const firstOpenRouter = urls.findIndex((u) => u.includes("openrouter.ai"));
    expect(firstOpenRouter).toBeGreaterThan(0);
    expect(urls.slice(0, firstOpenRouter).every((u) => u.includes("groq.com"))).toBe(true);
    expect(urls.slice(firstOpenRouter).every((u) => u.includes("openrouter.ai"))).toBe(true);
  });
});

describe("the money rule: our keys serve free models only", () => {
  const env = { GROQ_API_KEY: "k", OPENROUTER_API_KEY: "k" };
  const ids = (e: Env, model?: string) => freeLinksFor(e, model).map((l) => l.model);
  const PAID = "anthropic/claude-opus-latest";

  it("ignores a billed or unknown CAUSIUS_MODEL, and starts at a free one", () => {
    const chain = ids(env);
    for (const model of [PAID, "google/gemma-4-26b-a4b-it", "not-a-model"]) {
      expect(ids({ ...env, CAUSIUS_MODEL: model })).toEqual(chain);
      expect(freeLinks({ OPENROUTER_API_KEY: "k", CAUSIUS_MODEL: model }).every((l) => l.model.endsWith("free"))).toBe(true);
    }
    const free = chain.at(-2)!;
    expect(ids({ ...env, CAUSIUS_MODEL: free })[0]).toBe(free);
  });

  it("drops a billed id from the OpenRouter override, for the chain, the picker and photos", () => {
    const e = { OPENROUTER_API_KEY: "k", CAUSIUS_OPENROUTER_MODELS: `${PAID},cohere/north-mini-code:free` };
    expect(ids(e)).toEqual(["cohere/north-mini-code:free"]);
    expect(offeredModels(e).map((m) => m.id)).toEqual(["cohere/north-mini-code:free"]);
    expect(freeAvailability(e)).toEqual({ text: true, photo: false });
    expect(ids({ OPENROUTER_API_KEY: "k", CAUSIUS_OPENROUTER_MODELS: PAID })).toEqual([]);
  });

  it("ignores a model the browser sent that is not free here, even when the operator named it", () => {
    expect(ids(env, PAID)).toEqual(ids(env));
    expect(ids({ ...env, CAUSIUS_MODEL: PAID }, PAID)).toEqual(ids(env));
  });

  it("lets the browser pick a free model that comes before CAUSIUS_MODEL", () => {
    const [first, ...rest] = ids(env);
    expect(ids({ ...env, CAUSIUS_MODEL: rest.at(-1) }, first)[0]).toBe(first);
  });

  it("never sends a billed model to a vendor from the quick check", async () => {
    const { impl, bodies } = recording();
    await analyzeLetter(request(), { env: { ...env, CAUSIUS_MODEL: PAID, CAUSIUS_OPENROUTER_MODELS: PAID }, fetchImpl: impl });
    expect(bodies.length).toBeGreaterThan(0);
    expect(bodies.some((b) => b.includes(PAID))).toBe(false);
  });
});

/** A vendor that refuses every call, so the whole chain is walked. */
function recording() {
  const bodies: string[] = [];
  const impl: typeof fetch = async (_url, init) => {
    bodies.push(String(init?.body ?? ""));
    return new Response("{}", { status: 404 });
  };
  return { impl, bodies };
}

describe("reading the reply", () => {
  it("finds the JSON in a reply wrapped in prose or a code fence", () => {
    expect(extractJson('Here you go:\n```json\n{"title":"t"}\n```')).toEqual({ title: "t" });
    expect(extractJson("no json here")).toBeNull();
    expect(extractJson("{ broken")).toBeNull();
  });

  it("does not let the model choose the id or tick the checklist", () => {
    const c = caseFromReply(REPLY);
    expect(c?.id).toMatch(/^c_/);
    expect(c?.asks).toEqual([
      { id: "a1", text: "Send a passport copy", evidence: ["All pages"], done: false },
    ]);
  });

  it("is not a case when the model answered with something else", () => {
    expect(caseFromReply("I cannot help with that.")).toBeNull();
    expect(caseFromReply('{"summary":"no title"}')).toBeNull();
    expect(caseFromReply("[1,2,3]")).toBeNull();
  });
});

describe("analyzeLetter", () => {
  it("says not_configured, and calls nobody, when no free vendor is keyed", async () => {
    const { impl, seen } = vendor(REPLY);
    expect(freeLinks({})).toEqual([]);
    expect(freeAvailability({})).toEqual({ text: false, photo: false });
    expect(await analyzeLetter(request(), { env: {}, fetchImpl: impl })).toEqual({
      ok: false,
      error: "not_configured",
    });
    expect(seen).toEqual([]);
  });

  it("serves from the shared chain when a vendor key is present", async () => {
    const { impl, seen } = vendor(REPLY);
    const outcome = await analyzeLetter(request(), {
      env: { GROQ_API_KEY: "shared-key" },
      fetchImpl: impl,
    });
    expect(outcome).toMatchObject({ ok: true, ownModel: false });
    expect(outcome.ok && outcome.case.title).toBe("Office asks for documents");
    expect(outcome.ok && outcome.servedBy).toMatch(/^groq\//);
    expect(seen[0].auth).toBe("Bearer shared-key");
  });

  it("serves a reader's own key from the reader's own model, never the shared key", async () => {
    const { impl, seen } = vendor(REPLY);
    const outcome = await analyzeLetter(
      request({ byok: { vendor: "mistral", apiKey: "reader-key", model: "mistral-large-latest" } }),
      { env: { GROQ_API_KEY: "shared-key" }, fetchImpl: impl },
    );
    expect(outcome).toMatchObject({ ok: true, ownModel: true });
    expect(seen).toHaveLength(1);
    expect(seen[0].url).toContain("mistral.ai");
    expect(seen[0].auth).toBe("Bearer reader-key");
    expect(seen[0].body).toMatchObject({ model: "mistral-large-latest" });
  });

  it("refuses an own-model config that is not from the closed vendor list", async () => {
    const { impl, seen } = vendor(REPLY);
    const outcome = await analyzeLetter(
      request({ byok: { vendor: "https://evil.example", apiKey: "k", model: "m" } }),
      { env: { GROQ_API_KEY: "shared-key" }, fetchImpl: impl },
    );
    expect(outcome).toEqual({ ok: false, error: "bad_own_model" });
    expect(seen).toEqual([]);
  });

  it("reports an answer that is not a case as unreadable, not as a case", async () => {
    const { impl } = vendor("I'm sorry, I can't read that.");
    expect(
      await analyzeLetter(request(), { env: { GROQ_API_KEY: "k" }, fetchImpl: impl }),
    ).toEqual({ ok: false, error: "unreadable_analysis" });
  });

  it("reports busy when every link refuses", async () => {
    const impl: typeof fetch = async () =>
      Response.json({ error: { message: "upstream down" } }, { status: 500 });
    expect(
      await analyzeLetter(
        request({ byok: { vendor: "mistral", apiKey: "reader-key", model: "mistral-large-latest" } }),
        { env: {}, fetchImpl: impl },
      ),
    ).toEqual({ ok: false, error: "busy" });
  });
});

describe("every date the letter sets (round 3, item 15)", () => {
  it("keeps a hearing whose quote is in the letter, and drops one whose quote is not", async () => {
    const letter = "Please respond by 1 December 2026. A hearing is scheduled on 15 January 2027.";
    const reply = JSON.stringify({
      title: "Lease",
      deadline: "2026-12-01",
      deadlineQuote: "Please respond by 1 December 2026.",
      dates: [
        { date: "2027-01-15", kind: "hearing", quote: "A hearing is scheduled on 15 January 2027." },
        { date: "2027-02-01", kind: "appointment", quote: "An inspection takes place on 1 February 2027." },
      ],
    });
    const { impl } = vendor(reply);
    const out = await analyzeLetter(request({ text: letter }), { env: { GROQ_API_KEY: "k" }, fetchImpl: impl, today: "2026-12-07" });
    expect(out.ok && out.case.dates).toEqual([{ date: "2027-01-15", kind: "hearing", quote: "A hearing is scheduled on 15 January 2027." }]);
  });
});

describe("a passed deadline is not the headline (round 3, item 8)", () => {
  const env = { GROQ_API_KEY: "k" };
  it("takes the next stated date ahead and keeps the passed one", async () => {
    const letter = "Dear Ms Muster,\nPlease send the photos by 1 December 2026 and the repair quote by 15 December 2026.\nKind regards";
    const { impl } = vendor(JSON.stringify({ title: "Repair claim", deadline: "2026-12-01", deadlineQuote: "Please send the photos by 1 December 2026" }));
    const out = await analyzeLetter(request({ text: letter }), { env, fetchImpl: impl, today: "2026-12-07" });
    expect(out.ok && out.case.deadline).toBe("2026-12-15");
    expect(out.ok && out.case.deadlineQuote).toContain("15 December 2026");
    expect(out.ok && out.case.passedDeadlines).toEqual([{ date: "2026-12-01", quote: "Please send the photos by 1 December 2026" }]);
  });

  it("keeps the passed date when nothing is ahead", async () => {
    const letter = "Please send the photos by 1 December 2026.";
    const { impl } = vendor(JSON.stringify({ title: "Repair claim", deadline: "2026-12-01", deadlineQuote: "Please send the photos by 1 December 2026." }));
    const out = await analyzeLetter(request({ text: letter }), { env, fetchImpl: impl, today: "2026-12-07" });
    expect(out.ok && out.case.deadline).toBe("2026-12-01");
    expect(out.ok && out.case.passedDeadlines).toBeUndefined();
  });
});

describe("the reader's language (round 3, item 9)", () => {
  const env = { GROQ_API_KEY: "k" };
  /** A vendor that answers each call with the next reply. */
  function replies(list: string[]) {
    const seen: unknown[] = [];
    const impl: typeof fetch = async (_input, init) => {
      seen.push(JSON.parse(String(init?.body ?? "{}")));
      return Response.json({ choices: [{ message: { role: "assistant", content: list[Math.min(seen.length - 1, list.length - 1)] } }] });
    };
    return { impl, seen };
  }
  const GERMAN = {
    title: "Repair claim for the car",
    summary: "The garage asks for photos.\nYou want to answer.\nSend the photos.",
    area: "Vertragsrecht und Schadenersatz",
    consequence: "Wenn Sie nicht antworten, wird die Versicherung den Fall schliessen und die Kosten werden nicht übernommen, und Sie müssen die Reparatur selbst bezahlen.",
    notes: ["Senden Sie die Fotos mit der Post oder per E-Mail an die Versicherung, und bewahren Sie eine Kopie davon für Ihre Unterlagen auf.", "Die Frist ist im Brief genannt, und eine Verlängerung können Sie schriftlich beantragen, wenn Sie mehr Zeit brauchen."],
    tierReason: "Es ist eine einfache Anfrage, die Sie mit den Unterlagen selbst beantworten können.",
  };
  const ENGLISH = {
    ...GERMAN,
    area: "Contract law and damages",
    consequence: "If you do not answer, the insurer will close the case and the costs will not be covered.",
    notes: ["Send the photos by post or email and keep a copy."],
    tierReason: "A simple request you can answer with your documents.",
  };

  it("asks once for the reader's language when the reader fields are in another, and takes the second reply", async () => {
    const { impl, seen } = replies([JSON.stringify(GERMAN), JSON.stringify(ENGLISH)]);
    const out = await analyzeLetter(request({ locale: "en" }), { env, fetchImpl: impl, today: "2026-12-07" });
    expect(seen).toHaveLength(2);
    expect(JSON.stringify(seen[1])).toContain("must be in English");
    expect(out.ok && out.case.consequence).toBe(ENGLISH.consequence);
  });

  it("makes one call when the reply is in the reader's language", async () => {
    const { impl, seen } = replies([JSON.stringify(ENGLISH)]);
    await analyzeLetter(request({ locale: "en" }), { env, fetchImpl: impl, today: "2026-12-07" });
    expect(seen).toHaveLength(1);
  });

  it("never makes a third call, even when the second reply is still in another language", async () => {
    const { impl, seen } = replies([JSON.stringify(GERMAN), JSON.stringify(GERMAN), JSON.stringify(ENGLISH)]);
    const out = await analyzeLetter(request({ locale: "en" }), { env, fetchImpl: impl, today: "2026-12-07" });
    expect(seen).toHaveLength(2);
    expect(out.ok).toBe(true);
  });
});
