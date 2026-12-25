import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { copyText, DraftText, DraftView, rewriteChoices, rewriteMessage } from "./DraftView";

const labels = { copy: "Copy", copied: "Copied", copyFailed: "Could not copy", download: "Download", loading: "Loading", loadFailed: "Could not load" };

describe("DraftView", () => {
  it("wraps a long line instead of scrolling it", () => {
    const long = "word ".repeat(200).trim();
    const html = renderToStaticMarkup(createElement(DraftText, { text: `${long}\n\nSecond paragraph` }));
    expect(html).toContain("whitespace-pre-wrap");
    expect(html).toContain("overflow-wrap:anywhere");
    expect(html).toContain("max-w-prose");
    expect(html.match(/<p /g)).toHaveLength(2);
  });

  it("starts collapsed with an accessible document toggle", () => {
    const html = renderToStaticMarkup(createElement(DraftView, { name: "Refund request", url: "/api/matters/m/documents/d", labels }));
    expect(html).toContain('aria-expanded="false"');
    expect(html).toContain("Refund request");
    expect(html).not.toContain("Copy");
  });

  it("copies the text and says whether it worked", async () => {
    let written = "";
    expect(await copyText("Dear Sir", async (t) => void (written = t))).toBe("copied");
    expect(written).toBe("Dear Sir");
    expect(await copyText("x", async () => Promise.reject(new Error("denied")))).toBe("failed");
  });
});

describe("DraftText and markup", () => {
  it("never shows tool-call markup from a draft stored before the guard", () => {
    const html = renderToStaticMarkup(createElement(DraftText, { text: "Dear Sir,\n\n<tool_call>{\"name\":\"read_law\",\"arguments\":{}}</tool_call>\n\nThank you." }));
    expect(html).not.toContain("tool_call");
    expect(html).toContain("Thank you.");
  });
});

describe("rewrite in the reader's language (round 3, item 16)", () => {
  it("offers the button only when the reader may write, and asks in one message", () => {
    const withButton = renderToStaticMarkup(createElement(DraftView, { name: "Refund request", url: "/d", labels, rewrite: { menuLabel: "Language", choices: [{ locale: "de", label: "Rewrite in German", onClick: () => {} }] } }));
    expect(withButton).toContain("Rewrite in German");
    expect(renderToStaticMarkup(createElement(DraftView, { name: "Refund request", url: "/d", labels }))).not.toContain("Rewrite");
    expect(rewriteMessage("Refund request", "German")).toBe("Please rewrite the draft 'Refund request' in German");
  });
});

describe("the rewrite button on the draft row (round 4, item 14)", () => {
  const label = (l: string) => `Rewrite in ${l}`;
  it("is visible without expanding the draft, with a menu of the other languages", () => {
    const choices = rewriteChoices("Refund request", "de", "en", () => {}, label);
    const html = renderToStaticMarkup(createElement(DraftView, { name: "Refund request", url: "/d", labels, rewrite: { menuLabel: "Language", choices } }));
    const draftToggleEnd = html.indexOf("</button>");
    // The reader's own language first, outside the collapsed draft.
    expect(html.indexOf("Rewrite in de")).toBeGreaterThan(draftToggleEnd);
    // The others in the small menu; never the draft's own language.
    for (const l of ["fr", "it"]) expect(html).toContain(`Rewrite in ${l}`);
    expect(choices.map((c) => c.locale)).toEqual(["de", "fr", "it"]);
  });
  it("never offers the draft's own language; the page's first when it is another, else the next (QA, 25 Dec, D4)", () => {
    const order = (ui: "en" | "de" | "fr" | "it", draft?: "en" | "de" | "fr" | "it") => rewriteChoices("x", ui, draft, () => {}, label).map((c) => c.locale);
    expect(order("en", "en")).toEqual(["de", "fr", "it"]);
    expect(order("en", "de")).toEqual(["en", "fr", "it"]);
    expect(order("de", "de")).toEqual(["fr", "it", "en"]);
    expect(order("it", "it")).toEqual(["en", "de", "fr"]);
    expect(order("fr")).toEqual(["it", "en", "de"]);
  });
  it("sends rewriteMessage once per click, in the language picked", () => {
    const sent: string[] = [];
    const choices = rewriteChoices("Refund request", "en", "en", (m) => sent.push(m), label);
    choices.find((c) => c.locale === "fr")!.onClick();
    expect(sent).toEqual([rewriteMessage("Refund request", "French")]);
  });
});
