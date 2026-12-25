/**
 * Where a letter sits inside other text: an answer, an earlier answer in the
 * history, a draft body. One detector for every place that needs it (the
 * history the model sees, the tone check of an answer, one letter per draft).
 *
 * A letter is a salutation..closing span, a fenced prose block, or a quoted
 * (`>`) block that holds a salutation or a closing.
 */
import { looksLikeProse } from "./unfence";

const SALUTATION =
  /^[ \t>*_]*(?:Dear\b|Hello\b|To whom it may concern|Sehr geehrte|Guten Tag\b|Liebe[rs]?\s|Madame|Monsieur|Mesdames|Bonjour\b|Gentil[ei]\b|Egregi[oa]\b|Spettabile\b|Buongiorno\b)/im;
const CLOSING =
  /^[ \t>*_]*(?:Kind regards|Best regards|Warm regards|Regards|Yours(?: sincerely| faithfully| truly)?|Sincerely|Mit (?:freundlichen|besten) Gr(?:ü|ue)(?:ss|ß)en|Mit freundlichem Gru(?:ss|ß)|Freundliche Gr(?:ü|ue)(?:ss|ß)e|Beste Gr(?:ü|ue)(?:ss|ß)e|Cordialement|(?:Meilleures |Sincères )?[Ss]alutations|Veuillez agréer|Cordiali saluti|Distinti saluti)\b/im;

/** The index of the last closing line ("Kind regards", "Freundliche Grüsse" …) of `lines`, or -1. */
export function closingLineIndex(lines: readonly string[]): number {
  for (let i = lines.length - 1; i >= 0; i--) if (CLOSING.test(lines[i]!)) return i;
  return -1;
}

/** A closing line without its closing words: ", Martin" of "Kind regards, Martin". */
export function withoutClosingWords(line: string): string {
  return line.replace(CLOSING, "");
}

/** A line that opens a letter: "Dear …", "Sehr geehrte …", "Madame, Monsieur", "Gentile …". */
export function isSalutation(line: string): boolean {
  return SALUTATION.test(line);
}

export interface LetterBlock {
  start: number;
  end: number;
  text: string;
}

function lineEnd(text: string, at: number): number {
  const n = text.indexOf("\n", at);
  return n < 0 ? text.length : n;
}

/** Salutation..closing spans; the closing takes one short signature line with it. */
export function letterSpans(text: string): LetterBlock[] {
  const spans: LetterBlock[] = [];
  let from = 0;
  for (;;) {
    const rest = text.slice(from);
    const sal = SALUTATION.exec(rest);
    if (!sal) break;
    const start = from + sal.index;
    const afterSal = lineEnd(text, start);
    const close = CLOSING.exec(text.slice(afterSal));
    if (!close) break;
    // Another salutation before this closing starts the next letter: this one ends unclosed there.
    const closeAt = afterSal + close.index;
    let end = lineEnd(text, closeAt);
    const next = /\n[ \t]*([^\n]{1,60})\s*(?=\n|$)/.exec(text.slice(end));
    if (next && next.index <= 2 && !SALUTATION.test(next[1]!)) end += next.index + next[0].length;
    spans.push({ start, end, text: text.slice(start, end) });
    from = end;
  }
  return spans;
}

/** Every letter-shaped block of `text`, in order, not overlapping. */
export function letterBlocks(text: string): LetterBlock[] {
  const blocks: LetterBlock[] = [];
  for (const m of text.matchAll(/(^|\n)```[^\n]*\n([\s\S]*?)\n?```(?=\n|$)/g)) {
    const start = m.index! + m[1]!.length;
    const body = m[2]!;
    if (looksLikeProse(body) || SALUTATION.test(body) || CLOSING.test(body)) blocks.push({ start, end: m.index! + m[0].length, text: body });
  }
  for (const m of text.matchAll(/(?:^|\n)((?:[ \t]*>[^\n]*(?:\n|$))+)/g)) {
    const quoted = m[1]!;
    const start = m.index! + m[0].length - quoted.length;
    const body = quoted.replace(/^[ \t]*> ?/gm, "");
    if (SALUTATION.test(body) || CLOSING.test(body)) blocks.push({ start, end: start + quoted.trimEnd().length, text: body });
  }
  const inside = (at: number) => blocks.some((b) => at >= b.start && at < b.end);
  for (const s of letterSpans(text)) if (!inside(s.start)) blocks.push(s);
  return blocks.sort((a, b) => a.start - b.start);
}

/** `text` with each letter block replaced by what `by` returns for it. */
export function replaceLetters(text: string, by: (block: LetterBlock) => string): string {
  let out = "";
  let at = 0;
  for (const b of letterBlocks(text)) {
    if (b.start < at) continue;
    out += text.slice(at, b.start) + by(b);
    at = b.end;
  }
  return out + text.slice(at);
}
