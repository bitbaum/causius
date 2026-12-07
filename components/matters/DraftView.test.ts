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

  it("is a details element with a copy button and the download link", () => {
    const html = renderToStaticMarkup(createElement(DraftView, { name: "Refund request", url: "/api/matters/m/documents/d", labels }));
    expect(html).toContain("<details");
    expect(html).toContain("<summary");
    expect(html).toContain("Refund request");
    expect(html).toContain('href="/api/matters/m/documents/d"');
    expect(html).toContain("Copy");
    expect(html).toContain('aria-live="polite"');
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
  it("is visible without expanding the draft, with a menu of the other three languages", () => {
    const choices = rewriteChoices("Refund request", "de", () => {}, label);
    const html = renderToStaticMarkup(createElement(DraftView, { name: "Refund request", url: "/d", labels, rewrite: { menuLabel: "Language", choices } }));
    const draftEnd = html.indexOf("</details>");
    // The reader's own language first, outside the collapsed draft.
    expect(html.indexOf("Rewrite in de")).toBeGreaterThan(draftEnd);
    // The other three in the small menu.
    for (const l of ["en", "fr", "it"]) expect(html).toContain(`Rewrite in ${l}`);
    expect(choices.map((c) => c.locale)).toEqual(["de", "en", "fr", "it"]);
  });
  it("sends rewriteMessage once per click, in the language picked", () => {
    const sent: string[] = [];
    const choices = rewriteChoices("Refund request", "en", (m) => sent.push(m), label);
    choices.find((c) => c.locale === "fr")!.onClick();
    expect(sent).toEqual([rewriteMessage("Refund request", "French")]);
  });
});
