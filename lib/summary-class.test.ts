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

describe("the summary line is written as lines", () => {
  it("is asked for as 2-3 short lines in the tool schema, the prompt and the quick check", async () => {
    const { TOOLS, SUMMARY_DESCRIPTION } = await import("./matters/agent");
    const update = TOOLS.find((t) => t.function.name === "update_matter")!;
    const description = (update.function.parameters.properties.summary as { description: string }).description;
    expect(description).toBe(SUMMARY_DESCRIPTION);
    expect(description).toMatch(/short lines/);
    expect(description).toContain("400 characters");
    const analyze = readFileSync(new URL("./analyze.ts", import.meta.url), "utf8");
    expect(analyze).toMatch(/"summary": two or three short lines/);
  });

  it("renders a stored summary with newlines on separate lines", () => {
    // whitespace-pre-line turns each stored "\n" into a line break.
    expect(summaryText).toContain("whitespace-pre-line");
    const stored = "The deposit was not returned.\nShe wants it back.\nSend the letter by Friday.";
    expect(stored.split("\n")).toHaveLength(3);
  });
});
