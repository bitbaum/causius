import { describe, expect, it } from "vitest";
import { hasMarkup, parseMarkupCalls, stripMarkup } from "./tool-markup";

const NAMES = ["search_law", "read_law", "web_search", "draft_document"];
/** The stored answer on the live site, 7 Dec (QA matter A). */
const LIVE = `[tool search_law] <parameter=terms> ["Mietvertrag", "Kündigung", "Zürich"] </parameter> <parameter=places> ["ZH"] </parameter> </function> </tool_call>`;

describe("tool-call markup", () => {
  it("reads the live [tool x] <parameter> form as a call", () => {
    expect(parseMarkupCalls(LIVE, NAMES)).toEqual([
      { name: "search_law", args: JSON.stringify({ terms: ["Mietvertrag", "Kündigung", "Zürich"], places: ["ZH"] }) },
    ]);
  });

  it("reads Hermes <tool_call>{json}</tool_call> and Qwen <function=x> forms", () => {
    expect(parseMarkupCalls(`<tool_call>\n{"name": "read_law", "arguments": {"act": "OR", "article": "62"}}\n</tool_call>`, NAMES)).toEqual([
      { name: "read_law", args: JSON.stringify({ act: "OR", article: "62" }) },
    ]);
    expect(
      parseMarkupCalls(`<tool_call>\n<function=web_search>\n<parameter=query>\nGoogle Cloud refund\n</parameter>\n</function>\n</tool_call>`, NAMES),
    ).toEqual([{ name: "web_search", args: JSON.stringify({ query: "Google Cloud refund" }) }]);
  });

  it("ignores names that are not tools", () => {
    expect(parseMarkupCalls(`<function=rm_rf><parameter=path>/</parameter></function>`, NAMES)).toEqual([]);
  });

  it("knows markup and strips all of it, leaving the prose", () => {
    expect(hasMarkup(LIVE)).toBe(true);
    expect(hasMarkup("Plain answer with a [1] citation.")).toBe(false);
    expect(stripMarkup(LIVE)).toBe("");
    const mixed = `Here is what I found.\n\n<tool_call>{"name":"read_law","arguments":{"act":"OR","article":"1"}}</tool_call>\n\nThe rest.`;
    const out = stripMarkup(mixed);
    expect(out).toContain("Here is what I found.");
    expect(out).toContain("The rest.");
    expect(out).not.toMatch(/tool_call|<function|<parameter|\[tool /);
  });
});
