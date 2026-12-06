/**
 * A letter in a code block scrolls sideways and is cut at the column (live,
 * 6 Dec 2026). Prose a model fenced is turned into a quotation before the
 * answer is stored; real code, and the blocks the chat UI itself reads
 * (chat_ui, quick_replies, any named language), stay as they are.
 */

const PLAIN = new Set(["", "text", "txt", "markdown", "md", "plaintext", "plain"]);
const FENCE = /(^|\n)```([A-Za-z0-9_+-]*)[^\n]*\n([\s\S]*?)\n?```(?=\n|$)/g;

/** Mostly sentences: long enough, words per line, sentence marks, few code characters. */
export function looksLikeProse(body: string): boolean {
  const text = body.trim();
  if (text.length <= 200) return false;
  const words = text.split(/\s+/).length;
  const lines = text.split("\n").filter((l) => l.trim()).length;
  const marks = (text.match(/[.!?:](?:\s|$)/g) ?? []).length;
  const codeChars = (text.match(/[{}();<>=\\|]/g) ?? []).length;
  return words / lines >= 4 && marks >= 2 && codeChars / text.length < 0.02;
}

export function unfence(answer: string): string {
  return answer.replace(FENCE, (block, lead: string, lang: string, body: string) => {
    if (!PLAIN.has(lang.toLowerCase()) || !looksLikeProse(body)) return block;
    const quoted = body
      .trim()
      .split("\n")
      .map((line) => (line.trim() ? `> ${line}` : ">"))
      .join("\n");
    return `${lead}${quoted}`;
  });
}
