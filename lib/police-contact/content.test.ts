import { describe, expect, it } from "vitest";
import { CONTENT_VERSION, OFFICER_LINES, RIGHTS_CONTENT } from "./content";
import { articlesIn, lawUrl, splitArticles } from "./articles";

const LOCALES = ["en", "de"] as const;

function strings(value: unknown): string[] {
  if (typeof value === "string") return [value];
  return value && typeof value === "object" ? Object.values(value).flatMap(strings) : [];
}

describe("the reviewed content, v2", () => {
  it("names its version", () => {
    expect(CONTENT_VERSION).toBe("v2, Causius·legal + Solon, 13 Dec 2026");
  });

  it.each(LOCALES)("%s has 8 items and exactly three lines per state", (locale) => {
    const c = RIGHTS_CONTENT[locale];
    expect(c.items).toHaveLength(8);
    expect(Object.keys(c.steps)).toEqual(["id", "questioned", "held"]);
    for (const step of Object.values(c.steps)) expect(step.lines).toHaveLength(3);
    expect(c.steps.id.lines.map((l) => Boolean(l.practicalTip))).toEqual([false, false, true]);
  });

  it("has the five German lines for the officer, two of them with a blank", () => {
    expect(OFFICER_LINES).toHaveLength(5);
    expect(OFFICER_LINES[1]).toContain("bevor ich aussage");
    expect(OFFICER_LINES.map((l) => l.includes("______"))).toEqual([false, false, false, true, true]);
  });

  it("keeps the disclaimer and the Pikett label word for word", () => {
    expect(RIGHTS_CONTENT.en.disclaimer).toBe(
      "General information about Swiss criminal procedure, not legal advice for your situation. For advice on your case, talk to a lawyer.",
    );
    expect(RIGHTS_CONTENT.de.disclaimer).toBe(
      "Allgemeine Informationen zum Schweizer Strafprozessrecht, keine Rechtsberatung im Einzelfall. Für Ihren Fall wenden Sie sich an eine Anwältin oder einen Anwalt.",
    );
    expect(RIGHTS_CONTENT.en.ui.pikettLabel).toBe("Pikett Strafverteidigung (canton of Zurich) 044 201 00 10, 24 h");
    expect(RIGHTS_CONTENT.de.ui.pikettLabel).toBe("Pikett Strafverteidigung (Kanton Zürich) 044 201 00 10, 24 h");
  });

  it("writes Swiss German and shows nothing editorial", () => {
    const all = strings([RIGHTS_CONTENT, OFFICER_LINES]).join("\n");
    expect(all).not.toContain("ß");
    expect(all).not.toMatch(/DRAFT|Internal notes|Source:|fixed point|you can insist/i);
  });

  it("links every article it cites to Solon's reader", () => {
    const cited = new Set(strings([RIGHTS_CONTENT, OFFICER_LINES]).flatMap(articlesIn));
    expect([...cited].sort((a, b) => a - b)).toEqual([
      68, 78, 85, 90, 91, 113, 129, 130, 132, 135, 158, 159, 163, 169, 178, 180, 214, 215, 219, 352, 354, 355, 356, 357, 429, 430,
    ]);
    for (const n of cited) {
      expect(lawUrl(n)).toBe(`https://solon.orangecat.ch/law/46d2d1e8-76b6-4f17-a9e6-c4a8a119e646?at=art_${n}`);
    }
  });

  it("splits a text into article links without changing a character", () => {
    const text = "Art. 352 Abs. 1, 354 Abs. 1–3, 356 Abs. 1 and 4, 357, 85 Abs. 4 lit. a, 91 Abs. 2 StPO, more than 10 days (Art. 130), 2 things";
    const parts = splitArticles(text);
    expect(parts.map((p) => p.text).join("")).toBe(text);
    expect(parts.filter((p) => p.article).map((p) => p.article)).toEqual([352, 354, 356, 357, 85, 91, 130]);
  });
});
