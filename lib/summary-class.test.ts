import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { summaryText } from "@/components/ui";

describe("a matter's summary", () => {
  it("keeps the line breaks it was stored with", () => {
    expect(summaryText).toContain("whitespace-pre-line");
    // The workspace renders the summary with that class, not a bare paragraph.
    const workspace = readFileSync(new URL("../components/matters/MatterWorkspace.tsx", import.meta.url), "utf8");
    expect(workspace).toContain("<p className={summaryText}>{m.core.summary}</p>");
  });
});
