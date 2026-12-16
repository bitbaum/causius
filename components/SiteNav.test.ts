import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { NextIntlClientProvider } from "next-intl";
import { describe, expect, it, vi } from "vitest";
import en from "../messages/en.json";

/**
 * Round 4, item 14: on a matter page a click on DE stayed on /en/. The switch is
 * a plain <a> to /de/matters/<id> in BOTH header instances (desktop and the
 * folded phone menu), and nothing on the page takes the click away from it.
 */
vi.mock("@/i18n/navigation", async (actual) => ({
  ...(await actual<typeof import("@/i18n/navigation")>()),
  usePathname: () => "/matters/0b5c2c3e",
  Link: ({ href, children, ...rest }: { href: string; children: unknown }) => createElement("a", { href, ...rest }, children as never),
}));

describe("the language switch on a matter page", () => {
  it("is a plain link to the same matter in the other language, in both header instances", async () => {
    const { SiteNav } = await import("./SiteNav");
    const html = renderToStaticMarkup(createElement(NextIntlClientProvider, { locale: "en", messages: en } as unknown as Parameters<typeof NextIntlClientProvider>[0], createElement(SiteNav)));
    expect(html.match(/href="\/de\/matters\/0b5c2c3e"/g)).toHaveLength(2);
    expect(html.match(/href="\/fr\/matters\/0b5c2c3e"/g)).toHaveLength(2);
  });

  it("has no click handler that could keep the browser on the old language", () => {
    const nav = readFileSync(new URL("./SiteNav.tsx", import.meta.url), "utf8");
    const languages = nav.slice(nav.indexOf("function Languages"));
    expect(languages).not.toMatch(/onClick|preventDefault|router\./);
    // A document- or window-level click listener (the menu's outside click) never swallows the click.
    const files = (dir: string): string[] =>
      readdirSync(dir).flatMap((f) => (statSync(join(dir, f)).isDirectory() ? files(join(dir, f)) : f.endsWith(".tsx") ? [join(dir, f)] : []));
    for (const file of files(new URL(".", import.meta.url).pathname)) {
      const source = readFileSync(file, "utf8");
      if (/(?:document|window)\.addEventListener\(\s*["'](?:click|pointerdown|mousedown)/.test(source))
        expect(source, file).not.toMatch(/preventDefault|stopPropagation/);
    }
  });
});
