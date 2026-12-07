/**
 * Calendar facts, computed here and never by a model.
 *
 * Found on the live site (6 Dec 2026): a model wrote "Mon 4 Dec" for a Friday.
 * It had been given "Today: 2026-12-06" and no weekday, so it guessed. The
 * weekday of a date is arithmetic; this file does the arithmetic and corrects
 * any weekday a model wrote in front of a date (withCorrectWeekdays).
 *
 * Pure: no clock, no I/O. Dates are ISO "YYYY-MM-DD" and are read as UTC days,
 * so the machine's time zone cannot move a date.
 */

export type DateLocale = "en" | "de" | "fr" | "it";
export type WeekdayStyle = "long" | "short";

const LONG: Record<DateLocale, readonly string[]> = {
  en: ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"],
  de: ["Sonntag", "Montag", "Dienstag", "Mittwoch", "Donnerstag", "Freitag", "Samstag"],
  fr: ["dimanche", "lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi"],
  it: ["domenica", "lunedì", "martedì", "mercoledì", "giovedì", "venerdì", "sabato"],
};
const SHORT: Record<DateLocale, readonly string[]> = {
  en: ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"],
  de: ["So", "Mo", "Di", "Mi", "Do", "Fr", "Sa"],
  fr: ["dim", "lun", "mar", "mer", "jeu", "ven", "sam"],
  it: ["dom", "lun", "mar", "mer", "gio", "ven", "sab"],
};
const LOCALES = ["en", "de", "fr", "it"] as const;

const MONTHS: Record<DateLocale, readonly (readonly string[])[]> = {
  en: [["january", "jan"], ["february", "feb"], ["march", "mar"], ["april", "apr"], ["may"], ["june", "jun"], ["july", "jul"], ["august", "aug"], ["september", "sep", "sept"], ["october", "oct"], ["november", "nov"], ["december", "dec"]],
  de: [["januar", "jan", "jänner"], ["februar", "feb"], ["märz", "mär", "mrz"], ["april", "apr"], ["mai"], ["juni", "jun"], ["juli", "jul"], ["august", "aug"], ["september", "sep", "sept"], ["oktober", "okt"], ["november", "nov"], ["dezember", "dez"]],
  fr: [["janvier", "janv", "jan"], ["février", "févr", "fév"], ["mars", "mar"], ["avril", "avr"], ["mai"], ["juin"], ["juillet", "juil"], ["août"], ["septembre", "sept", "sep"], ["octobre", "oct"], ["novembre", "nov"], ["décembre", "déc"]],
  it: [["gennaio", "gen"], ["febbraio", "feb"], ["marzo", "mar"], ["aprile", "apr"], ["maggio", "mag"], ["giugno", "giu"], ["luglio", "lug"], ["agosto", "ago"], ["settembre", "set", "sett"], ["ottobre", "ott"], ["novembre", "nov"], ["dicembre", "dic"]],
};

export const isIsoDate = (s: string): boolean => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const d = new Date(`${s}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
};

const toIso = (y: number, m: number, d: number): string | null => {
  const s = `${String(y).padStart(4, "0")}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
  return isIsoDate(s) ? s : null;
};

/** 0 = Sunday … 6 = Saturday. */
export function weekdayIndex(iso: string): number {
  return new Date(`${iso}T00:00:00Z`).getUTCDay();
}

/** The weekday of an ISO date in a language, from the platform's calendar data (UTC, so no time zone moves it). */
/** The weekday a full name means (Sunday = 0), in en/de/fr/it; null when it is not one. */
export function weekdayOfName(word: string): number | null {
  const w = word.toLowerCase();
  for (const lang of LOCALES) {
    const i = LONG[lang].findIndex((name) => name.toLowerCase() === w);
    if (i >= 0) return i;
  }
  return null;
}

export function weekdayOf(iso: string, locale: DateLocale | string = "en", style: WeekdayStyle = "long"): string {
  const lang = (LOCALES as readonly string[]).includes(locale) ? (locale as DateLocale) : "en";
  const idx = weekdayIndex(iso);
  // The platform's name when it has one; the table above is the fallback and the form text is rewritten to.
  try {
    const name = new Intl.DateTimeFormat(lang, { weekday: style, timeZone: "UTC" }).format(new Date(`${iso}T00:00:00Z`));
    if (name) return name;
  } catch {
    /* fall through */
  }
  return (style === "long" ? LONG : SHORT)[lang][idx]!;
}

/** "Fri 2026-12-04": the date with its true weekday, for tool results and tables. */
export function dayLabel(iso: string, locale: DateLocale | string = "en"): string {
  return `${weekdayOf(iso, locale, "short")} ${iso}`;
}

/** Today's date in Zurich, YYYY-MM-DD: the day a Swiss deadline is counted from, whatever the server's clock zone. Injected by callers that test. */
export function zurichToday(now = new Date()): string {
  return new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Zurich" }).format(now);
}

export function addDays(iso: string, n: number): string {
  return new Date(Date.parse(`${iso}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
}

/** Whole days from `from` to `to` (negative when `to` is earlier). */
export function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);
}

/** A table the model can copy from: `days` days from today, date → weekday. */
export function calendarTable(today: string, days = 21, locale: DateLocale | string = "en"): string {
  return Array.from({ length: days }, (_, i) => {
    const d = addDays(today, i);
    return `${d} ${weekdayOf(d, locale, "long")}`;
  }).join("\n");
}

// — Reading a date out of text ————————————————————————————————————————————————

const norm = (s: string) => s.toLowerCase();
const monthWords = new Map<string, { month: number; langs: Set<DateLocale> }>();
for (const lang of LOCALES)
  MONTHS[lang].forEach((names, i) => {
    for (const n of names) {
      const entry = monthWords.get(n) ?? { month: i + 1, langs: new Set<DateLocale>() };
      entry.langs.add(lang);
      monthWords.set(n, entry);
    }
  });

type DateParts = { month: number; day: number; year?: number; langs?: Set<DateLocale>; length: number };

const ARTICLE = "(?:the|den|dem|am|le|il|el|on)\\s+";

/** A date written right after a weekday: the part that follows it, read from the start of `tail`. */
export function readDateAfter(tail: string): DateParts | null {
  let m: RegExpExecArray | null;
  // 2026-12-04
  if ((m = /^[\s,.]*?(\d{4})-(\d{2})-(\d{2})\b/.exec(tail))) {
    const iso = toIso(Number(m[1]), Number(m[2]), Number(m[3]));
    return iso ? { month: Number(m[2]), day: Number(m[3]), year: Number(m[1]), length: m[0].length } : null;
  }
  // 4.12. / 04.12.2026
  if ((m = new RegExp(`^[,.:]?\\s*(?:${ARTICLE})?(\\d{1,2})\\.\\s?(\\d{1,2})\\.(?:\\s?(\\d{4}))?(?!\\d)`, "i").exec(tail))) {
    return { month: Number(m[2]), day: Number(m[1]), year: m[3] ? Number(m[3]) : undefined, length: m[0].length };
  }
  // 4 December 2026, 4. Dezember, 4th of December, 4 déc.
  if ((m = new RegExp(`^[,.:]?\\s*(?:${ARTICLE})?(\\d{1,2})(?:st|nd|rd|th|er)?\\.?\\s*(?:of\\s+)?(\\p{L}+)\\.?(?:\\s+(\\d{4}))?`, "iu").exec(tail))) {
    const word = monthWords.get(norm(m[2]!));
    if (word) return { month: word.month, day: Number(m[1]), year: m[3] ? Number(m[3]) : undefined, langs: word.langs, length: m[0].length };
  }
  // December 4, Dec 4th, 2026
  if ((m = new RegExp(`^[,.:]?\\s*(?:${ARTICLE})?(\\p{L}+)\\.?\\s+(\\d{1,2})(?:st|nd|rd|th)?(?!\\d)(?:,?\\s+(\\d{4}))?`, "iu").exec(tail))) {
    const word = monthWords.get(norm(m[1]!));
    if (word) return { month: word.month, day: Number(m[2]), year: m[3] ? Number(m[3]) : undefined, langs: word.langs, length: m[0].length };
  }
  return null;
}

/**
 * The year that puts day and month nearest to `today` (a date in December
 * read in January is last December). A 29 February picks the nearest leap year.
 */
export function inferYear(month: number, day: number, today: string): string | null {
  const y = Number(today.slice(0, 4));
  let best: { iso: string; gap: number } | null = null;
  for (let candidate = y - 4; candidate <= y + 4; candidate++) {
    const iso = toIso(candidate, month, day);
    if (!iso) continue;
    const gap = Math.abs(daysBetween(today, iso));
    if (!best || gap < best.gap) best = { iso, gap };
  }
  return best?.iso ?? null;
}

// — Correcting the weekdays a model wrote —————————————————————————————————————

type WeekdayWord = { day: number; langs: Set<DateLocale>; style: WeekdayStyle };
const weekdayWords = new Map<string, WeekdayWord[]>();
for (const lang of LOCALES)
  for (const style of ["long", "short"] as const)
    (style === "long" ? LONG : SHORT)[lang].forEach((w, day) => {
      const key = norm(w);
      const list = weekdayWords.get(key) ?? [];
      const hit = list.find((x) => x.day === day && x.style === style);
      if (hit) hit.langs.add(lang);
      else list.push({ day, langs: new Set([lang]), style });
      weekdayWords.set(key, list);
    });
// "Tues", "Thur", "Thurs", "Sept": common English forms, read as the short form.
for (const [w, day] of [["tues", 2], ["thur", 4], ["thurs", 4]] as const)
  weekdayWords.set(w, [{ day, langs: new Set<DateLocale>(["en"]), style: "short" }]);

const WEEKDAY_RE = new RegExp(
  `(?<![\\p{L}\\p{N}])(${[...weekdayWords.keys()].sort((a, b) => b.length - a.length).join("|")})(\\.?)(?![\\p{L}\\p{N}])`,
  "giu",
);

function shape(original: string, word: string, long: boolean, lang: DateLocale): string {
  if (original.length > 1 && original === original.toUpperCase()) return word.toUpperCase();
  // German nouns keep their capital; elsewhere the writer's case wins.
  if (lang !== "de" && original[0] === original[0]!.toLowerCase()) return word[0]!.toLowerCase() + word.slice(1);
  if (!long && original[0] === original[0]!.toUpperCase()) return word[0]!.toUpperCase() + word.slice(1);
  return word[0]!.toUpperCase() + word.slice(1);
}

/**
 * Rewrites every weekday word that stands right before a date it can read to
 * that date's true weekday: same language, same long or abbreviated form,
 * same capitalisation and dot. A date with no year gets the year that puts it
 * nearest to `today`. Text with no weekday-before-date, and weekdays already
 * right, come back unchanged.
 */
export function withCorrectWeekdays(
  text: string,
  options: { today: string; locale?: DateLocale | string },
): string {
  const locale = (LOCALES as readonly string[]).includes(options.locale ?? "") ? (options.locale as DateLocale) : undefined;
  let out = "";
  let last = 0;
  for (const hit of text.matchAll(WEEKDAY_RE)) {
    const start = hit.index!;
    const word = weekdayWords.get(norm(hit[1]!));
    if (!word || start < last) continue;
    const parts = readDateAfter(text.slice(start + hit[0].length, start + hit[0].length + 48));
    if (!parts) continue;
    const iso = parts.year ? toIso(parts.year, parts.month, parts.day) : inferYear(parts.month, parts.day, options.today);
    if (!iso) continue;
    const truth = weekdayIndex(iso);
    const spelled = word[0]!;
    // The language of the written word; when it fits several (mar, mer, ven), the month's, then the reader's.
    const langs = [...spelled.langs];
    const lang =
      langs.length === 1
        ? langs[0]!
        : ([...(parts.langs ?? [])].find((l) => spelled.langs.has(l)) ?? (locale && spelled.langs.has(locale) ? locale : langs[0]!));
    const long = spelled.style === "long";
    const table = long ? LONG[lang] : SHORT[lang];
    const replacement = shape(hit[1]!, table[truth]!, long, lang);
    if (replacement === hit[1]) continue;
    out += text.slice(last, start) + replacement + hit[2]!;
    last = start + hit[0].length;
  }
  return out + text.slice(last);
}

// — Dates stated in a text ————————————————————————————————————————————————————

/** Every date a text writes out, as ISO, in order. A date without a year gets the year nearest `today`. */
export function datesIn(text: string, today: string): string[] {
  const found: string[] = [];
  for (let i = 0; i < text.length; ) {
    const startsWord = /[\p{L}\p{N}]/u.test(text[i]!) && (i === 0 || !/[\p{L}\p{N}]/u.test(text[i - 1]!));
    const parts = startsWord ? readDateAfter(text.slice(i, i + 48)) : null;
    if (parts) {
      const iso = parts.year ? toIso(parts.year, parts.month, parts.day) : inferYear(parts.month, parts.day, today);
      if (iso) found.push(iso);
      i += Math.max(parts.length, 1);
    } else i++;
  }
  return found;
}

/** Words that say a date is a time limit, or a hearing or appointment the person must attend (round 3), in the four interface languages. */
const LIMIT_WORD =
  /(?<![\p{L}\p{N}])(?:deadline|due(?:\s+(?:on|by|date))?|by|until|no\s+later\s+than|frist|bis(?:\s+zum|\s+spätestens)?|spätestens|innert|délai|au\s+plus\s+tard(?:\s+le)?|jusqu['’]au|avant\s+le|d['’]ici\s+le|scadenza|entro(?:\s+il)?|fino\s+al|termine|hearing|scheduled\s+(?:on|for)|appointment|Verhandlung|Termin|Anhörung|audience|rendez-vous|udienza|appuntamento)(?![\p{L}\p{N}])/giu;

/**
 * The dates a text gives as a time limit: the first date within a short
 * distance after a deadline word ("Frist: 11. Dezember", "reply by 11 December").
 * Deterministic and offline; it reads the person's own words and documents,
 * never a model's.
 */
export function statedDeadlineDates(text: string, today: string): string[] {
  const out = new Set<string>();
  for (const hit of text.matchAll(LIMIT_WORD)) {
    const from = hit.index! + hit[0].length;
    const window = text.slice(from, from + 60).split(/[.!?](?:\s|$)/)[0] ?? "";
    // A sentence end ends the window; a date abbreviation's dot must not.
    const first = datesIn(text.slice(from, from + 60), today)[0];
    if (first && window.length > 0) out.add(first);
  }
  return [...out];
}
