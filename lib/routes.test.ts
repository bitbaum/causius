import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { EXTERNAL } from "./routes";

/**
 * The source link is hidden while the forge does not answer reliably
 * (2026-12-06: one timeout and one 8.4 s answer in six tries). A link that
 * sometimes hangs is a dead link, and the replacement is nothing, not GitHub.
 */
describe("the repository link", () => {
  it("is hidden, with its licence link", () => {
    expect(EXTERNAL.repo).toBeNull();
    expect(EXTERNAL.license).toBeNull();
  });

  it("is not replaced by a GitHub address", () => {
    for (const value of Object.values(EXTERNAL)) expect(value ?? "").not.toContain("github.com");
  });

  it.each(["components/site/SiteFooter.tsx", "app/[locale]/platform/page.tsx", "app/[locale]/security/page.tsx"])(
    "%s renders nothing for a null link",
    (file) => {
      const source = readFileSync(file, "utf8");
      const uses = source.match(/href=\{EXTERNAL\.(repo|license)\}/g) ?? [];
      expect(uses.length).toBeGreaterThan(0);
      for (const key of ["repo", "license"]) {
        const hrefs = source.split(`href={EXTERNAL.${key}}`).length - 1;
        const guards = source.split(`{EXTERNAL.${key} && (`).length - 1;
        expect(guards).toBe(hrefs);
      }
      expect(source).not.toContain("github.com");
    },
  );
});
