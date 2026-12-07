/**
 * A draft states only facts the person gave. Found by QA on the live site
 * (6 Dec 2026): a rent letter for a person who named no amount said
 * "Mietrückstände von 800 CHF". Every amount, reference number and past date
 * in a draft must appear in the person's own words or documents, in a page or
 * law text read this turn, or be a [square-bracket placeholder]; what is not
 * found is refused and the model is told to use a placeholder or ask.
 *
 * Dates after today are proposals (a reply date), not facts, and are allowed;
 * today and any date recorded as a deadline are allowed.
 */
import { datesIn } from "../dates";

const CUR = "CHF|Fr\\.|SFr\\.|USD|EUR|US\\$|\\$|€|£|Franken|francs?|Euros?|Dollars?";
const GROUP = "[\\s\\u00a0\\u202f]";
const NUM = `\\d{1,3}(?:(?:['’]|${GROUP}|[.,])\\d{3})+(?:[.,]\\d{1,2})?(?:\\.[-–—])?|\\d+(?:[.,]\\d{1,2})?(?:\\.[-–—])?`;
const AMOUNT = new RegExp(`(?<![\\p{L}\\p{N}])(?:(?:${CUR})\\s*(${NUM})|(${NUM})\\s*(?:${CUR}))(?![\\p{L}\\p{N}])`, "giu");
const ANY_NUMBER = new RegExp(NUM, "g");

/** "1'234.50", "1.234,50", "1 234,50", "800.-" → the number they write. NaN when it is not one. */
export function numberValue(raw: string): number {
  let s = raw.trim().replace(/[.,]?[-–—]$/, "");
  s = s.replace(/['’]/g, "").replace(new RegExp(GROUP, "g"), "");
  const dot = s.lastIndexOf(".");
  const comma = s.lastIndexOf(",");
  if (dot >= 0 && comma >= 0) {
    const decimal = dot > comma ? "." : ",";
    s = decimal === "." ? s.replace(/,/g, "") : s.replace(/\./g, "").replace(",", ".");
  } else if (dot >= 0 || comma >= 0) {
    const sep = dot >= 0 ? "." : ",";
    const parts = s.split(sep);
    // "1.234" and "1,234,567" are thousands; "12,50" and "1.5" are decimals.
    if (parts.length > 2 || parts[1]!.length === 3) s = parts.join("");
    else s = `${parts[0]}.${parts[1]}`;
  }
  return Number(s);
}

const numbersIn = (texts: readonly string[]) => {
  const out = new Set<number>();
  for (const t of texts) for (const m of t.matchAll(ANY_NUMBER)) {
    const v = numberValue(m[0]);
    if (Number.isFinite(v)) out.add(v);
  }
  return out;
};

const squash = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "");
const withoutPlaceholders = (s: string) => s.replace(/\[[^\]]*\]/g, " ");
const REFERENCE = /#\s?(\d{3,})\b|(?<![\p{L}\p{N}])(?:Nr\.?|No\.?|N°|Ref\.?|Reference|Referenz|Aktenzeichen|Case(?:\s+(?:number|no\.?))?|Dossier|Fall)\s*:?\s*(?!\d{1,2}\b)(?=[\w\-/.]*\d)([A-Z0-9][\w\-/.]{3,}\w)/giu;

export interface FactSources {
  /** The person's own messages and uploaded documents. */
  own: readonly string[];
  /** Page and law text read this turn. */
  tools: readonly string[];
  /** Dates of deadlines held or recorded. */
  recordedDates: readonly string[];
  today: string;
}

/** The amounts, reference numbers and past dates in `body` that nothing the person gave supports, as written. */
export function inventedFacts(body: string, src: FactSources): string[] {
  const text = withoutPlaceholders(body);
  const known = [...src.own, ...src.tools];
  const values = numbersIn(known);
  const squashed = squash(known.join("\n"));
  const bad: string[] = [];

  for (const m of text.matchAll(AMOUNT)) {
    const value = numberValue(m[1] ?? m[2]!);
    if (Number.isFinite(value) && !values.has(value)) bad.push(m[0].trim());
  }
  const amountSpans = [...text.matchAll(AMOUNT)].map((m) => m[0]);
  for (const m of text.matchAll(REFERENCE)) {
    const ref = m[1] ?? m[2]!;
    if (amountSpans.some((a) => a.includes(ref))) continue;
    if (!squashed.includes(squash(ref))) bad.push(m[1] ? `#${ref}` : ref);
  }
  for (const m of text.matchAll(/(?<![\p{L}\p{N}#.,'’])\d{6,}(?![\p{L}\p{N}])/gu)) {
    const run = m[0];
    if (amountSpans.some((a) => a.includes(run)) || bad.some((b) => b.includes(run))) continue;
    if (!squashed.includes(run)) bad.push(run);
  }
  const knownDates = new Set([...datesIn(known.join("\n"), src.today), ...src.recordedDates, src.today]);
  for (const d of new Set(datesIn(text, src.today))) if (d < src.today && !knownDates.has(d)) bad.push(d);

  return [...new Set(bad)];
}

/** What the model is told when a draft is not stored for these. */
export function factsRefusal(values: readonly string[]): string {
  const list = values.slice(0, 5).join(", ");
  return `not stored: ${list} ${values.length > 1 ? "are" : "is"} not in the person's documents or words; use a [placeholder] or ask`;
}
