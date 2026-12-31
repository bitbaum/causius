/**
 * The suggested replies of an answer, however the model wrote them.
 *
 * chatkit's `extractReplies` takes its own fenced block, or one array at the
 * very end. Live, 31 Dec 2026, a model wrote a heading, two arrays of one
 * reply each and a quoted line, and the person read brackets and quotes. So
 * every line that is nothing but such an array becomes replies too, with the
 * quoted lines and the heading that belong to it.
 */
import { extractReplies } from "@bitbaum/chatkit";

const MAX_REPLIES = 4;
const MAX_LENGTH = 60;
const QUOTED = `(?:"[^"\\n]{1,200}"|“[^”\\n]{1,200}”|„[^“”\\n]{1,200}[“”]|«[^»\\n]{1,200}»)`;
/** Inside an array also 'single quotes', where an apostrophe in a word does not end one. */
const ITEM = `(?:${QUOTED}|'(?:[^'\\n]|'(?=\\p{L})){1,200}')`;
const BULLET = "(?:[-*•]|\\d+[.)])?";
/** ["Send it"], also over several lines, behind a bullet or in backticks. */
const ARRAY = new RegExp(`^[ \\t]*${BULLET}[ \\t]*\`?\\[\\s*${ITEM}(?:\\s*,\\s*${ITEM})*\\s*,?\\s*\\]\`?[ \\t]*,?[ \\t]*$`, "gmu");
const QUOTED_LINE = new RegExp(`^[ \\t]*${BULLET}[ \\t]*${QUOTED}[ \\t]*,?[ \\t]*$`, "u");
const LABEL =
  /^[\s#>*_]*(?:(?:suggested|quick|possible)\s+(?:quick\s+)?(?:repl(?:y|ies)|responses?|answers?)|(?:vorgeschlagene|mögliche|schnelle)\s+antworten|schnellantworten|antwortvorschläge|réponses\s+(?:suggérées|rapides|possibles)|risposte\s+(?:suggerite|rapide|possibili))[\s*_:]*$/iu;
/** Stands in for an array while the lines around it are read. */
const MARK = "\u0000";

const strings = (s: string) => [...s.matchAll(new RegExp(ITEM, "gu"))].map((m) => m[0].slice(1, -1).trim());

export function takeReplies(answer: string): { text: string; replies: string[] } {
  const own = extractReplies(answer);
  const found: string[] = [];
  const arrays: string[][] = [];
  const lines = own.text
    .replace(ARRAY, (array) => {
      arrays.push(strings(array));
      return MARK;
    })
    // A code fence with nothing but arrays in it goes with them.
    .replace(new RegExp(`^[ \\t]*\`\`\`\\w*[ \\t]*\\n((?:\\s*${MARK}\\s*)+)\`\`\`[ \\t]*$`, "gm"), (_, marks: string) => marks.trim())
    .split("\n");
  const goes = new Set<number>();
  const quoted = (at: number) => lines[at] !== undefined && QUOTED_LINE.test(lines[at]!);
  const blank = (at: number) => lines[at] !== undefined && !lines[at]!.trim();
  /** Takes the arrays and quoted lines from `at` on. */
  const take = (at: number, step: 1 | -1): boolean => {
    let any = false;
    for (; blank(at) || lines[at] === MARK || quoted(at); at += step) {
      if (blank(at)) continue;
      any = true;
      goes.add(at);
    }
    return any;
  };
  for (const [i, line] of lines.entries()) {
    if (LABEL.test(line)) {
      if (take(i + 1, 1)) goes.add(i);
    } else if (line === MARK && !goes.has(i)) {
      take(i, -1);
      take(i, 1);
    }
  }
  if (!goes.size) return own;
  for (const i of [...goes].sort((a, b) => a - b)) {
    if (lines[i] === MARK) found.push(...arrays.shift()!);
    else if (quoted(i)) found.push(...strings(lines[i]!));
  }
  const text = lines.filter((_, i) => !goes.has(i)).join("\n").replace(/\n{3,}/g, "\n\n").trim();
  // An array at the very end without a fence stood after the ones found here.
  const all = (/```quick_replies/i.test(answer) ? [...own.replies, ...found] : [...found, ...own.replies]).filter((r) => r && r.length <= MAX_LENGTH);
  return { text, replies: all.filter((r, i) => all.findIndex((x) => x.toLowerCase() === r.toLowerCase()) === i).slice(0, MAX_REPLIES) };
}
