import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";
import de from "../../messages/de.json";
import en from "../../messages/en.json";
import fr from "../../messages/fr.json";
import it_ from "../../messages/it.json";
import { CAPABILITY_KEYS } from "../capabilities";
import { COMPLIANCE, entryOf, gapsOn, SCREENS, type ComplianceEntry, type ScreenPath } from "./registry";

const entries: readonly ComplianceEntry[] = COMPLIANCE;

function sources(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((f) => {
    const path = join(dir, f.name);
    return f.isDirectory() ? sources(path) : /(?<!\.test)\.tsx?$/.test(f.name) ? [path] : [];
  });
}
const code = ["app", "components", "lib"].flatMap(sources).map((path) => ({ path, text: readFileSync(path, "utf8") }));
/** How a feature is switched on in this repository: an environment variable compared with "1". */
const flags = new Set(code.flatMap(({ text }) => [...text.matchAll(/\benv\.([A-Z][A-Z0-9_]+)\s*===\s*["']1["']/g)].map((m) => m[1])));

describe("the compliance registry", () => {
  it("has an entry for every feature flag in the code", () => {
    expect([...flags]).toEqual(expect.arrayContaining(["CAUSIUS_CASE_SPACE", "CAUSIUS_POLICE_CONTACT"]));
    const known = new Set(entries.map((e) => e.flag));
    expect([...flags].filter((flag) => !known.has(flag))).toEqual([]);
  });

  it("reads flags in one way only, so none escapes the check above", () => {
    // Settings that hold a value, not switches.
    const settings = ["CAUSIUS_MASTER_KEY", "CAUSIUS_MODEL", "CAUSIUS_DEV_URL"];
    const read = new Set(code.flatMap(({ text }) => [...text.matchAll(/\benv(?:\.|\[["'])(CAUSIUS_[A-Z0-9_]+)/g)].map((m) => m[1])));
    expect([...read].filter((name) => !flags.has(name) && !settings.includes(name))).toEqual([]);
  });

  it("places every capability once", () => {
    expect(entries.flatMap((e) => e.capabilities ?? []).sort()).toEqual([...CAPABILITY_KEYS].sort());
  });

  it("has unique ids, and names a gap and what closes it", () => {
    expect(new Set(entries.map((e) => e.id)).size).toBe(entries.length);
    for (const e of entries) for (const text of [e.feature, e.gap, e.closes]) expect(text.length, e.id).toBeGreaterThan(5);
  });

  it("calls nothing compliant without the lawyer who confirmed it", () => {
    for (const e of entries) if (e.status === "compliant") expect(e.reviewedBy && e.reviewedOn, e.id).toBeTruthy();
  });
});

describe("what a page tells the reader", () => {
  const root = "app/[locale]";
  const pages = code.filter(({ path }) => path.startsWith(root) && path.endsWith("page.tsx"));
  const screenOf = (path: string) => relative(root, path).replace(/\/?page\.tsx$/, "") as ScreenPath;

  it("knows every page of the site, and no page that is gone", () => {
    expect(pages.map(({ path }) => screenOf(path)).sort()).toEqual(Object.keys(SCREENS).sort());
  });

  it("renders the notice on every page with a feature that is not yet compliant", () => {
    for (const { path, text } of pages) {
      const screen = screenOf(path);
      const gaps = SCREENS[screen].some((id) => entryOf(id).status === "not_yet");
      expect(text.includes(`<ComplianceNotice screen="${screen}"`), path).toBe(gaps);
    }
  });

  it("has the gap's words in every language for every feature a page names", () => {
    const shown = [...new Set(Object.values(SCREENS).flat())].filter((id) => entryOf(id).status === "not_yet").sort();
    for (const tree of [en, de, fr, it_]) {
      expect(Object.keys(tree.Compliance.gap).sort()).toEqual(shown);
      expect(tree.Compliance.notYet).toContain("{gap}");
    }
  });

  it("leaves out what is behind a flag that is off", () => {
    expect(gapsOn("matters/[id]", {})).toEqual(["model-providers", "hosting"]);
    expect(gapsOn("matters/[id]", { CAUSIUS_CASE_SPACE: "1" })).toContain("dispute-rooms");
    expect(gapsOn("rights", { CAUSIUS_POLICE_CONTACT: "1" })).toEqual([]);
  });
});
