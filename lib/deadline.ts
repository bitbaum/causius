import { z } from "zod";
import { isSourcedRule, type DeadlineRule } from "./law/deadline-rules";

/**
 * Where a deadline comes from: exactly one of three kinds, always shown.
 *
 * - letter: the sentence of the person's own document it was read from, which
 *   the case page highlights in the letter text. The reader can check it.
 * - user: a date the person set (or a date with nothing to check it against).
 * - law: a rule Solon returned WITH a link to its publisher. HARD RULE: this
 *   kind exists only when `isSourcedRule` passes; it is never inferred from
 *   a model's answer, an imported file or a stored value. Solon has no
 *   deadline-rule API yet (lib/law/deadline-rules.ts), so today nothing
 *   produces it.
 */
export type DeadlineSource =
  | { kind: "letter"; quote: string }
  | { kind: "user" }
  | {
      kind: "law";
      ruleId: string;
      period: DeadlineRule["period"];
      trigger: DeadlineRule["trigger"];
      sourceUrl: string;
      contentSha256: string;
    };

/**
 * What is stored with a case or a matter item. Only the two kinds a person
 * can vouch for: a stored "law" would let an imported file claim the law's
 * authority. The letter's quote is stored once, as `deadlineQuote` / `quote`.
 */
export const StoredSourceKind = z.enum(["letter", "user"]);
export type StoredSourceKind = z.infer<typeof StoredSourceKind>;

/** The kind to store for a deadline that is being created now. */
export function storedKind(quote: string | undefined | null): StoredSourceKind {
  return quote && quote.trim() ? "letter" : "user";
}

/**
 * The one kind to show. Order: a law rule Solon returned with a source link
 * (only when the deadline has no quote of the person's own: a date read from a
 * letter is the letter's); then a stored kind, if it can be backed (a "letter"
 * with no quote cannot); then, for old records with no kind: letter if a quote
 * exists, else user.
 */
export function resolveDeadlineSource(input: {
  stored?: StoredSourceKind | null;
  quote?: string | null;
  rule?: DeadlineRule | null;
}): DeadlineSource {
  const quote = input.quote?.trim();
  if (input.rule && isSourcedRule(input.rule) && !quote && input.stored !== "user") {
    const { ruleId, period, trigger, sourceUrl, contentSha256 } = input.rule;
    return { kind: "law", ruleId, period, trigger, sourceUrl, contentSha256 };
  }
  if (input.stored === "user") return { kind: "user" };
  if (quote) return { kind: "letter", quote };
  return { kind: "user" };
}

// — Countdown ——————————————————————————————————————————————————————————————

export type Countdown =
  | { state: "later"; days: number }
  | { state: "tomorrow"; days: 1 }
  | { state: "today"; days: 0 }
  | { state: "overdue"; days: number };

/** Whole days from `today` to `due` (both YYYY-MM-DD); `days` is how many are left, or how many ago when overdue. */
export function countdown(due: string, today: string): Countdown {
  const diff = Math.round((Date.parse(due) - Date.parse(today)) / 86_400_000);
  if (diff > 1) return { state: "later", days: diff };
  if (diff === 1) return { state: "tomorrow", days: 1 };
  if (diff === 0) return { state: "today", days: 0 };
  return { state: "overdue", days: -diff };
}

/** Red is for overdue only. Everything else is plain text. */
export const countdownTone = (c: Countdown): "overdue" | "plain" => (c.state === "overdue" ? "overdue" : "plain");

// — The sentence in the letter ——————————————————————————————————————————————

const QUOTE_MARKS = /[«»„“”‹›‘’"'`]/g;

/**
 * Where `quote` sits in `text`, tolerant of what a model changes when it copies:
 * runs of white space, quotation marks, case, and a leading or trailing
 * ellipsis. Null when it is not there; then nothing is highlighted and the
 * quote is still shown beside the date.
 */
export function locateQuote(text: string, quote: string): { start: number; end: number } | null {
  const core = quote
    .replace(/^\s*(\.{3}|…)/, "")
    .replace(/(\.{3}|…)\s*$/, "")
    .replace(QUOTE_MARKS, " ")
    .trim();
  if (core.length < 3) return null;
  const words = core.split(/\s+/).map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  const gap = `[\\s«»„“”‹›‘’"'\`]+`;
  const match = new RegExp(words.join(gap), "i").exec(text);
  return match ? { start: match.index, end: match.index + match[0].length } : null;
}

/** The letter in up to three parts, so the middle one can be marked. */
export function splitAtQuote(text: string, quote: string | undefined): { before: string; mark: string; after: string } {
  const at = quote ? locateQuote(text, quote) : null;
  if (!at) return { before: text, mark: "", after: "" };
  return { before: text.slice(0, at.start), mark: text.slice(at.start, at.end), after: text.slice(at.end) };
}

// — Calendar file ——————————————————————————————————————————————————————————

const icsText = (s: string) =>
  s.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");

/** RFC 5545 folding: lines of at most 75 octets, continued with a space; never inside a UTF-8 character. */
function fold(line: string): string {
  const out: string[] = [];
  let current = "";
  let bytes = 0;
  let limit = 75;
  for (const ch of line) {
    const size = new TextEncoder().encode(ch).length;
    if (bytes + size > limit) {
      out.push(current);
      current = " ";
      bytes = 1;
      limit = 75;
    }
    current += ch;
    bytes += size;
  }
  out.push(current);
  return out.join("\r\n");
}

const compact = (iso: string) => iso.replace(/-/g, "");

function nextDay(iso: string): string {
  return new Date(Date.parse(iso) + 86_400_000).toISOString().slice(0, 10);
}

/** A short stable id from what the event says, so importing it twice replaces rather than doubles. No case or matter id goes in. */
function uidOf(title: string, due: string): string {
  let h = 5381;
  for (const ch of `${due}\n${title}`) h = ((h << 5) + h + ch.codePointAt(0)!) >>> 0;
  return `${h.toString(16)}-${compact(due)}@causius`;
}

/**
 * One all-day event for one deadline. It carries the date and the title the
 * person sees, and nothing else: no description, no quote, no link, no case id.
 * `now` stamps the file (DTSTAMP is required) and is not personal.
 */
export function deadlineIcs(input: { title: string; due: string; now?: Date }): string {
  const stamp = (input.now ?? new Date()).toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
  const title = input.title.trim().slice(0, 200) || "Deadline";
  return (
    [
      "BEGIN:VCALENDAR",
      "VERSION:2.0",
      "PRODID:-//Causius//Deadline//EN",
      "CALSCALE:GREGORIAN",
      "METHOD:PUBLISH",
      "BEGIN:VEVENT",
      `UID:${uidOf(title, input.due)}`,
      `DTSTAMP:${stamp}`,
      `DTSTART;VALUE=DATE:${compact(input.due)}`,
      `DTEND;VALUE=DATE:${compact(nextDay(input.due))}`,
      `SUMMARY:${icsText(title)}`,
      "TRANSP:TRANSPARENT",
      "END:VEVENT",
      "END:VCALENDAR",
    ]
      .map(fold)
      .join("\r\n") + "\r\n"
  );
}

/** A file name with the date and nothing the person typed. */
export const icsFileName = (due: string) => `deadline-${due}.ics`;
