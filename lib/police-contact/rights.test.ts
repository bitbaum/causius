import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import RightsPage from "../../app/[locale]/rights/page";
import { RIGHTS_CONTENT } from "./content";

const render = async (locale: string) => renderToStaticMarkup(await RightsPage({ params: Promise.resolve({ locale }) }));
/** Markup back to the words a reader sees. */
const text = (html: string) =>
  html.replace(/<[^>]+>/g, "").replaceAll("&quot;", '"').replaceAll("&#x27;", "'").replaceAll("&lt;", "<").replaceAll("&gt;", ">").replaceAll("&amp;", "&");

beforeEach(() => vi.stubEnv("CAUSIUS_POLICE_CONTACT", "1"));
afterEach(() => vi.unstubAllEnvs());

describe("/rights", () => {
  it.each(["en", "de"] as const)("%s shows the whole reviewed card", async (locale) => {
    const c = RIGHTS_CONTENT[locale];
    const html = await render(locale);
    const seen = text(html);
    const items = html.split("data-item=").slice(1);
    expect(items).toHaveLength(8);
    // Item 7, who to call, cites no article in the reviewed text: it has the phone number instead.
    items.forEach((item, i) => expect(item).toContain(i === 6 ? "tel:+41442010010" : "https://solon.orangecat.ch/law/"));
    for (const item of c.items) for (const p of item.paragraphs) expect(seen).toContain(p);
    for (const line of [c.scope, c.disclaimer, c.ui.notAdvice, c.ui.pikettLabel, c.section4.wording, c.section4.witnesses]) {
      expect(seen).toContain(line);
    }
    for (const line of c.pocket) {
      expect(seen).toContain(line.de);
      expect(seen).toContain(line.en);
    }
    expect(seen).toContain(c.optionalPocket.de);
    expect(seen).toContain(c.ui.optional);
    expect(seen).toContain(c.ui.print);
  });

  it("prints on one A4 page with the frame and the buttons hidden", async () => {
    const { readFileSync } = await import("node:fs");
    const css = readFileSync("lib/police-contact/police.css", "utf8");
    expect(css).toMatch(/@page\s*{\s*size:\s*A4;\s*margin:\s*12mm;?\s*}/);
    expect(css).toContain("@media print");
    expect(css).toContain("body > header");
    expect(css).toContain("body > footer");
  });
});
