import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { POST } from "@/app/api/extract-pdf/route";
import {
  deadlineCorrect,
  readCases,
  readLetter,
  readReplies,
  report,
  scoreAll,
  scorePrivate,
  scoreReply,
  summary,
} from "./score";

const letters = new URL("./letters/", import.meta.url).pathname;
const replies = new URL("./replies/", import.meta.url).pathname;
const { cases, pdfs } = readCases(letters);

describe("deadline scorer", () => {
  it("matches the date exactly", () => {
    expect(deadlineCorrect("2026-12-04", "2026-12-04")).toBe(true);
    expect(deadlineCorrect("2026-12-04", "2026-12-05")).toBe(false);
  });

  it("counts null against null as correct, and a date against nothing as wrong", () => {
    expect(deadlineCorrect(null, null)).toBe(true);
    expect(deadlineCorrect(null, undefined)).toBe(true);
    expect(deadlineCorrect(null, "2026-12-04")).toBe(false);
    expect(deadlineCorrect("2026-12-04", null)).toBe(false);
  });

  const wrap = (o: object) => ({ id: "x", reply: `Here you go:\n${JSON.stringify({ title: "T", ...o })}` });

  it("reads the deadline through caseFromReply, prose around the JSON and all", () => {
    expect(scoreReply({ id: "x", expected: "2026-12-04" }, wrap({ deadline: "2026-12-04" })).correct).toBe(true);
    expect(scoreReply({ id: "x", expected: null }, wrap({})).correct).toBe(true);
    expect(scoreReply({ id: "x", expected: null }, wrap({ deadline: "2026-12-04" })).correct).toBe(false);
  });

  it("treats a reply that is not a case, or missing, as a miss even when none was expected", () => {
    expect(scoreReply({ id: "x", expected: null }, { id: "x", reply: "sorry, I cannot" })).toMatchObject({
      correct: false,
      problem: "unparseable",
    });
    expect(scoreReply({ id: "x", expected: null }, undefined)).toMatchObject({ correct: false, problem: "no_reply" });
  });

  it("summarises as correct/total", () => {
    const rs = [
      { id: "a", expected: null, actual: null, correct: true },
      { id: "b", expected: "2026-01-01", actual: null, correct: false },
    ];
    expect(summary(rs)).toEqual({ correct: 1, total: 2, pct: 50 });
    expect(report([], [])).toContain("deadline accuracy 0/0 (0%)");
  });
});

describe("the eval set", () => {
  it("has 12 to 20 letters in German, French and English, two of them with no deadline", () => {
    expect(cases.length).toBeGreaterThanOrEqual(12);
    expect(cases.length).toBeLessThanOrEqual(20);
    expect(new Set(cases.map((c) => c.lang))).toEqual(new Set(["de", "fr", "en"]));
    expect(cases.filter((c) => c.expected === null).length).toBeGreaterThanOrEqual(2);
    expect(cases.filter((c) => c.kind === "relative").length).toBeGreaterThanOrEqual(5);
  });

  it("has a letter file and an ISO date for every case", () => {
    for (const c of cases) {
      expect(readLetter(letters, c).length).toBeGreaterThan(100);
      expect(c.today).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      if (c.expected) expect(c.expected).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    }
  });

  it("states each expected deadline's quote in the letter itself", () => {
    for (const c of cases.filter((x) => x.quote)) {
      expect(readLetter(letters, c).replace(/\s+/g, " ")).toContain(c.quote);
    }
  });

  it("scores the stored replies offline and reports the accuracy line", () => {
    const stored = readReplies(replies);
    for (const c of cases) expect(stored.has(c.id), `reply for ${c.id}`).toBe(true);
    const results = scoreAll(cases, stored);
    expect(results.every((r) => r.problem === undefined)).toBe(true);
    const { correct, total } = summary(results);
    expect(total).toBe(cases.length);
    expect(report(cases, results)).toContain(`deadline accuracy ${correct}/${total}`);
    // The fixtures hold exactly two deliberate misses, so the scorer is seen to fail too.
    expect(total - correct).toBe(2);
  });
});

describe("the eval PDFs", () => {
  async function extract(file: string) {
    const form = new FormData();
    form.set("file", new File([readFileSync(new URL(`./letters/${file}`, import.meta.url))], "letter.pdf"));
    return POST(new Request("http://x/api/extract-pdf", { method: "POST", body: form, headers: { "x-forwarded-for": "10.6.6.6" } }));
  }

  it("reads the text layer to the letter's words", async () => {
    for (const p of pdfs.filter((x) => x.layer === "text")) {
      const res = await extract(p.file);
      expect(res.status).toBe(200);
      const { text } = await res.json();
      const c = cases.find((x) => x.id === p.letter)!;
      expect(text.replace(/\s+/g, " ")).toContain(c.quote!.slice(0, 30));
    }
  });

  it("calls the image-only PDF a scan", async () => {
    for (const p of pdfs.filter((x) => x.layer === "none")) {
      const res = await extract(p.file);
      expect(res.status).toBe(422);
      expect((await res.json()).error).toBe("scanned_pdf");
    }
  });
});

describe("the optional private set", () => {
  const fresh = () => mkdtempSync(join(tmpdir(), "eval-private-"));

  it("is skipped quietly when the directory is absent", () => {
    expect(scorePrivate(join(fresh(), "nope")).lines).toEqual(["private set: not present, skipped"]);
  });

  it("is skipped when it has no letters or no stored replies", () => {
    const empty = fresh();
    writeFileSync(join(empty, "cases.json"), JSON.stringify({ cases: [] }));
    expect(scorePrivate(empty).lines[0]).toContain("no letters");
    const noReplies = fresh();
    writeFileSync(join(noReplies, "cases.json"), JSON.stringify({ cases: [{ id: "a", expected: null }] }));
    expect(scorePrivate(noReplies).lines[0]).toContain("no stored replies");
  });

  it("scores separately and prints only counts and positions", () => {
    const dir = fresh();
    const secret = "SECRET-ID-7";
    const day = "2031-05-17";
    writeFileSync(
      join(dir, "cases.json"),
      JSON.stringify({
        cases: [
          { id: secret, expected: day, today: "2031-05-01", lang: "de", kind: "absolute", file: "x.txt", quote: "SECRET QUOTE" },
          { id: "b", expected: null, today: "2031-05-01", lang: "de", kind: "none", file: "y.txt" },
        ],
      }),
    );
    mkdirSync(join(dir, "replies"));
    const reply = (id: string, o: object) =>
      writeFileSync(join(dir, "replies", `${id}.json`), JSON.stringify({ id, reply: JSON.stringify({ title: "T", ...o }) }));
    reply(secret, { deadline: "2031-05-18" });
    reply("b", {});
    const out = scorePrivate(dir);
    expect(out.scored).toEqual({ correct: 1, total: 2, pct: 50 });
    const text = out.lines.join("\n");
    expect(text).toContain("private: 1/2 (50%)");
    expect(text).toContain("MISS private #1");
    for (const leak of [secret, day, "2031-05-18", "SECRET QUOTE", "x.txt"]) expect(text).not.toContain(leak);
  });
});
