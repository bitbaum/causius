import { describe, expect, it } from "vitest";
import { unfence } from "./unfence";

const LETTER = "Dear Sir or Madam,\n\nI am writing about the invoice dated 3 December, which I did not expect. Could you please explain how the amount was calculated? I would be grateful for a reply by 18 December.\n\nThank you for your help, and I am happy to talk by phone.\n\nKind regards";

describe("unfence", () => {
  it("turns a fenced letter with no language into a blockquote", () => {
    const out = unfence(`Here is the draft:\n\n\`\`\`\n${LETTER}\n\`\`\`\n\nShall I adjust it?`);
    expect(out).not.toContain("```");
    expect(out).toContain("> Dear Sir or Madam,");
    expect(out).toContain(">\n> I am writing about the invoice");
    expect(out).toContain("Shall I adjust it?");
  });

  it("does the same for text, markdown and plaintext fences", () => {
    for (const lang of ["text", "markdown", "plaintext", "md", "TEXT"]) {
      expect(unfence(`\`\`\`${lang}\n${LETTER}\n\`\`\``)).not.toContain("```");
    }
  });

  it("keeps real code, named languages and the blocks the chat reads", () => {
    const code = "```js\nconst total = items.map((i) => i.price).reduce((a, b) => a + b, 0);\nconsole.log(total);\n```";
    expect(unfence(code)).toBe(code);
    const untagged = "```\nfunction add(a, b) {\n  return a + b;\n}\nconst x = add(1, 2); // { total: 3 }\nif (x === 3) { run(); }\nlet y = [1, 2, 3].map((n) => n * 2);\n```";
    expect(unfence(untagged)).toBe(untagged);
    const json = `\`\`\`chat_ui\n{"type":"callout","title":"Recommendation","body":"${"The useful takeaway. ".repeat(12)}"}\n\`\`\``;
    expect(unfence(json)).toBe(json);
    const replies = '```quick_replies\n["Yes", "No"]\n```';
    expect(unfence(replies)).toBe(replies);
    expect(unfence(`\`\`\`\n${LETTER.slice(0, 60)}\n\`\`\``)).toContain("```");
  });

  it("leaves an answer without fences alone", () => {
    expect(unfence("Plain answer. No blocks.")).toBe("Plain answer. No blocks.");
  });
});
