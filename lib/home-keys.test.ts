import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import de from "../messages/de.json";
import en from "../messages/en.json";
import fr from "../messages/fr.json";
import it_ from "../messages/it.json";

const locales = { en, de, fr, it: it_ } as Record<string, Record<string, unknown>>;
const source = readFileSync("app/[locale]/page.tsx", "utf8");

function at(root: Record<string, unknown>, path: string): unknown {
  return path.split(".").reduce<unknown>((n, k) => (n && typeof n === "object" ? (n as Record<string, unknown>)[k] : undefined), root);
}

/** Static keys read through `t("…")` (namespace Home) and `nav("…")` (MegaNav). */
function keys(fn: string): string[] {
  return [...source.matchAll(new RegExp(`\\b${fn}\\(\\s*"([^"]+)"`, "g"))].map((m) => m[1]);
}

describe("home page message keys", () => {
  it("finds the keys the page uses", () => {
    expect(keys("t")).toContain("help.directory");
  });

  for (const [locale, messages] of Object.entries(locales)) {
    it(`${locale} has every key the home page uses`, () => {
      const missing = [
        ...keys("t").filter((k) => typeof at(messages, `Home.${k}`) !== "string").map((k) => `Home.${k}`),
        ...keys("nav").filter((k) => typeof at(messages, `MegaNav.${k}`) !== "string").map((k) => `MegaNav.${k}`),
      ];
      expect(missing).toEqual([]);
    });
  }

  it("Home.help.directory is calm, non-empty text in every locale", () => {
    for (const messages of Object.values(locales)) {
      expect(String(at(messages, "Home.help.directory")).length).toBeGreaterThan(3);
    }
  });
});

describe("home meta description", () => {
  it.each([
    ["en", /Open global marketplace/],
    ["de", /Offener globaler Marktplatz/],
    ["fr", /Place de marché mondiale ouverte/],
    ["it", /Mercato globale aperto/],
  ])("%s names the open global marketplace", (locale, pattern) => {
    expect(at(locales[locale], "Meta.description")).toMatch(pattern);
  });
});
