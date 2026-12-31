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

const SUBJECT_LINE = /^[\s>*_#]*(?:Re|Subject|Betreff|Objet|Oggetto)[\s*_]*:/iu;
/** Openings only a letter has; "Hello" and "Guten Tag" may also greet the reader. */
const FORMAL = /^[ \t>*_]*(?:Dear\b|To whom it may concern|Sehr geehrte|Madame|Monsieur|Mesdames|Gentil[ei]\b|Egregi[oa]\b|Spettabile\b)/i;
/** What follows a letter without a closing: a heading, a rule, a bold label. */
const NEXT_PART = /^\s*(?:#{1,6}\s|-{3,}\s*$|\*{3,}\s*$|\*\*[^*\n]+\*\*:?\s*$)/;
const plain = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "");

/**
 * An answer without the letters written out in it: the saved draft is the one
 * version there is, and `pointer` says where (QA, 31 Dec 2026: the chat
 * printed a second letter, to another person and in the other side's voice).
 * A passage of the person's own documents that the answer quotes stays.
 * `found` is the first letter taken out, or undefined.
 */
export function withoutLetters(answer: string, pointer: string, own: readonly string[] = []): { text: string; found?: string } {
  const documents = plain(own.join("\n"));
  const quoted = (s: string) => {
    const sentences = s.split(/(?<=[.!?])\s+|\n+/).map(plain).filter((x) => x.length > 20);
    return sentences.length > 0 && sentences.every((x) => documents.includes(x));
  };
  let found: string | undefined;
  const put = () => (found === undefined ? `\n\n${pointer}\n\n` : "");
  let text = replaceLetters(answer, (b) => {
    const whole = answer.slice(b.start, b.end);
    if (quoted(b.text) || !b.text.split("\n").some((l) => SALUTATION.test(l) || CLOSING.test(l))) return whole;
    const shown = put();
    found ??= b.text;
    return shown;
  });
  // One that never closes runs to the next part of the answer.
  const lines = text.split("\n");
  const from = lines.findIndex((l) => FORMAL.test(l) && /[,:!]?[\s*_]*$/.test(l) && l.trim().length < 90);
  if (from >= 0 && !quoted(lines.slice(from).join("\n"))) {
    const next = lines.findIndex((l, i) => i > from && NEXT_PART.test(l));
    const letter = lines.splice(from, (next < 0 ? lines.length : next) - from, put(), "").slice(0);
    found ??= letter.join("\n");
    text = lines.join("\n");
  }
  if (found === undefined) return { text: answer };
  // The subject line that stood above it goes too.
  const kept = text.split("\n");
  const at = kept.findIndex((l) => l.includes(pointer));
  for (let i = at - 1; i >= 0 && (!kept[i]!.trim() || SUBJECT_LINE.test(kept[i]!)); i--) if (kept[i]!.trim()) kept.splice(i, 1);
  return { text: kept.join("\n").replace(/\n{3,}/g, "\n\n").trim(), found };
}
