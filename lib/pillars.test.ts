import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import de from "../messages/de.json";
import en from "../messages/en.json";
import fr from "../messages/fr.json";
import it_ from "../messages/it.json";

/**
 * Round 5, item 5. "Open access, verifiable trust." (ForLawyers.pillars) is
 * live copy: it is rendered on /for-lawyers, the page for advisors, firms and
 * counsel. It shows up in the page data of /helpers only because every page
 * ships the whole message bundle. So it is neither dead copy nor meant for the
 * /helpers directory; this pins both facts.
 */
const locales = { en, de, fr, it: it_ } as Record<string, { ForLawyers: { pillars: Record<string, unknown> } }>;
const page = readFileSync("app/[locale]/for-lawyers/page.tsx", "utf8");
const helpers = readFileSync("app/[locale]/helpers/page.tsx", "utf8");
const KEYS = [...page.matchAll(/const PILLARS = \[([^\]]+)\]/g)][0][1].match(/"([^"]+)"/g)!.map((k) => k.slice(1, -1));

describe("pillars section", () => {
  it("is rendered on /for-lawyers, with a title, a kicker and every card", () => {
    expect(KEYS.length).toBeGreaterThan(0);
    expect(page).toContain('t("pillars.title")');
    expect(page).toContain('t("pillars.kicker")');
    expect(page).toContain("t(`pillars.${key}.title`)");
    expect(page).toContain("t(`pillars.${key}.body`)");
  });

  it("is not on the /helpers directory", () => {
    expect(helpers).not.toContain("pillars");
  });

  for (const [locale, messages] of Object.entries(locales)) {
    it(`${locale} has the title, kicker and a title and body per card`, () => {
      const p = messages.ForLawyers.pillars as Record<string, unknown>;
      expect(typeof p.title).toBe("string");
      expect(typeof p.kicker).toBe("string");
      for (const k of KEYS) {
        const card = p[k] as { title: unknown; body: unknown };
        expect(typeof card.title).toBe("string");
        expect(typeof card.body).toBe("string");
      }
    });
  }
});
