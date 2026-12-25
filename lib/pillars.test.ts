import { readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { Pillars } from "../components/helpers/Pillars";
import de from "../messages/de.json";
import en from "../messages/en.json";
import fr from "../messages/fr.json";
import it_ from "../messages/it.json";

/**
 * Round 5, item 5 (decided: RENDER). "Open access, verifiable trust."
 * (ForLawyers.pillars) is live copy. It renders on /for-lawyers with each card's
 * text, and on /helpers as the title with the four card titles, so QA and
 * Funes see it on the page and not only in the page data.
 */
type Pillars = { title: string; kicker: string; [k: string]: unknown };
const locales = { en, de, fr, it: it_ } as unknown as Record<string, { ForLawyers: { pillars: Pillars } }>;
const TITLE: Record<string, string> = {
  en: "Open access, verifiable trust.",
  de: "Offener Zugang, prüfbares Vertrauen.",
  fr: "Accès ouvert, confiance vérifiable.",
  it: "Accesso aperto, fiducia verificabile.",
};
const KEYS = ["intake", "sharedRoom", "credentials", "solonLaw"];
const forLawyers = readFileSync("app/[locale]/for-lawyers/page.tsx", "utf8");
const helpers = readFileSync("app/[locale]/helpers/page.tsx", "utf8");

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/'/g, "&#x27;").replace(/"/g, "&quot;");
const copyOf = (locale: string) => {
  const p = locales[locale]!.ForLawyers.pillars;
  return {
    kicker: p.kicker,
    title: p.title,
    cards: KEYS.map((k) => p[k] as { title: string; body: string }),
  };
};

describe("pillars section", () => {
  it("both pages render the shared section with the ForLawyers.pillars copy", () => {
    for (const page of [forLawyers, helpers]) {
      expect(page).toContain("<Pillars");
      expect(page).toContain('pillars.title"');
      expect(page).toContain('pillars.kicker"');
      expect(page).toContain("pillars.${key}.title");
    }
    expect(forLawyers).toContain("pillars.${key}.body");
    expect(helpers).toContain("bodies={false}");
  });

  for (const locale of Object.keys(locales)) {
    it(`${locale}: /helpers shows "${TITLE[locale]}" and the four card titles`, () => {
      expect(locales[locale]!.ForLawyers.pillars.title).toBe(TITLE[locale]);
      const html = renderToStaticMarkup(createElement(Pillars, { copy: copyOf(locale), bodies: false }));
      expect(html).toContain(TITLE[locale]!);
      for (const c of copyOf(locale).cards) {
        expect(html).toContain(esc(c.title));
        expect(html).not.toContain(esc(c.body));
      }
    });
    it(`${locale}: /for-lawyers shows the cards with their text`, () => {
      const html = renderToStaticMarkup(createElement(Pillars, { copy: copyOf(locale) }));
      expect(html).toContain(TITLE[locale]!);
      for (const c of copyOf(locale).cards) expect(html).toContain(esc(c.body));
    });
  }
});
