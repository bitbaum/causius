/**
 * A draft states only facts the person gave. Found by QA on the live site
 * (6 Dec 2026): a rent letter for a person who named no amount said
 * "Mietrückstände von 800 CHF". Every amount, reference number and past date
 * in a draft must appear in the person's own words or documents, in a page or
 * law text read this turn, or be a [square-bracket placeholder]; what is not
 * found is refused and the model is told to use a placeholder or ask.
 *
 * Periods ("30 days") count as facts too (round 3), and a placeholder may only
 * name a missing fact, never hold a guessed value ("[14 days]").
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

/**
 * Periods: "30 days", "zwei Wochen", "30 jours", "30 giorni" (live, 7 Dec: "usually
 * 30 days from invoice date", from no document). A number or a number word and a
 * unit; weeks are also compared as days, so "two weeks" matches "14 Tagen".
 */
const NUMBER_WORDS: Record<string, number> = {
  one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, fourteen: 14, fifteen: 15, twenty: 20, thirty: 30, sixty: 60, ninety: 90,
  ein: 1, eine: 1, einen: 1, einem: 1, zwei: 2, drei: 3, vier: 4, fünf: 5, sechs: 6, sieben: 7, acht: 8, neun: 9, zehn: 10, zwölf: 12, vierzehn: 14, zwanzig: 20, dreissig: 30, dreißig: 30,
  un: 1, une: 1, deux: 2, trois: 3, quatre: 4, cinq: 5, sept: 7, huit: 8, neuf: 9, dix: 10, douze: 12, quinze: 15, vingt: 20, trente: 30, soixante: 60,
  uno: 1, una: 1, due: 2, tre: 3, quattro: 4, cinque: 5, sei: 6, sette: 7, otto: 8, nove: 9, dieci: 10, dodici: 12, quindici: 15, venti: 20, trenta: 30, sessanta: 60,
};
const UNITS: readonly [RegExp, "d" | "w" | "m" | "y"][] = [
  [/^(?:(?:business|working|calendar)\s+)?days?$|^(?:Arbeits|Werk|Kalender)?tag(?:e|en)?$|^jours?(?:\s+(?:ouvrables|ouvrés))?$|^giorn[oi](?:\s+lavorativi)?$/i, "d"],
  [/^weeks?$|^wochen?$|^semaines?$|^settiman[ae]$/i, "w"],
  [/^months?$|^monat(?:e|en)?$|^mois$|^mes[ei]$/i, "m"],
  [/^years?$|^jahr(?:e|en)?$|^ans?$|^années?$|^ann[oi]$/i, "y"],
];
const PERIOD = new RegExp(
  `(?<![\\p{L}\\p{N}])(\\d{1,3}|${Object.keys(NUMBER_WORDS).join("|")})[\\s-]+((?:(?:business|working|calendar)\\s+)?days?|(?:Arbeits|Werk|Kalender)?[Tt]ag(?:e|en)?|weeks?|[Ww]ochen?|semaines?|settiman[ae]|months?|[Mm]onat(?:e|en)?|mois|mes[ei]|years?|[Jj]ahr(?:e|en)?|années?|ans?|ann[oi]|jours?(?:\\s+(?:ouvrables|ouvrés))?|giorn[oi](?:\\s+lavorativi)?)(?![\\p{L}])`,
  "giu",
);

/** "30 days" → ["30d"]; "two weeks" → ["2w", "14d"]. Empty when it is not a period. */
function periodKeys(count: string, unitWord: string): string[] {
  const n = /^\d+$/.test(count) ? Number(count) : NUMBER_WORDS[count.toLowerCase()];
  const unit = UNITS.find(([re]) => re.test(unitWord.trim()))?.[1];
  if (!n || !unit) return [];
  return unit === "w" ? [`${n}w`, `${n * 7}d`] : unit === "d" && n % 7 === 0 ? [`${n}d`, `${n / 7}w`] : [`${n}${unit}`];
}

const periodsIn = (texts: readonly string[]) => {
  const out = new Set<string>();
  for (const t of texts) for (const m of t.matchAll(PERIOD)) for (const k of periodKeys(m[1]!, m[2]!)) out.add(k);
  return out;
};

/** A placeholder names a missing fact ([NAME], [INVOICE NUMBER]); one holding a value or a period guesses it. */
function guessedPlaceholder(inner: string): boolean {
  const s = inner.trim();
  // Redaction tokens ([NAME-1]) and source numbers ([1]) are not placeholders.
  if (/^\d+$/.test(s) || /^[A-Z]+(?:[-_][A-Z]+)*-\d+$/.test(s)) return false;
  PERIOD.lastIndex = 0;
  return /\d/.test(s) || PERIOD.test(s);
}

export interface FactSources {
  /** The person's own messages and uploaded documents. */
  own: readonly string[];
  /** Page and law text read this turn. */
  tools: readonly string[];
  /** Dates of deadlines held or recorded. */
  recordedDates: readonly string[];
  today: string;
}

/**
 * A reason or motive the letter gives for the person (round 4, item 2b; live,
 * 7 Dec: "as we need to reconcile our accounts for the upcoming fiscal
 * period", which the person never said). The clause runs to the end of the
 * sentence.
 */
const REASON =
  /(?<![\p{L}])(?:as\s+we\s+need|because\s+(?:we|I)|since\s+(?:we|I)|due\s+to\s+our|in\s+order\s+to|for\s+our\s+upcoming|as\s+our|as\s+I\s+need|da\s+wir|weil\s+(?:wir|ich)|um\s+unsere|car\s+nous|puisque\s+nous|afin\s+de|poiché|perché\s+dobbiamo|al\s+fine\s+di)(?![\p{L}])([^.!?;\n]{0,160})/giu;
/** Common words of five letters or more that carry no fact. */
const PLAIN = new Set(
  "would could should their there which about these those other after before being having please thank still again every where while until within without really further,müssen wurde werden würde unsere unserer unseren können sollte bitte diese dieser dieses einen einer eines unser haben nicht durch damit möchte,devons pouvons notre votre leurs cette celle avant après aussi toujours encore comme,dobbiamo possiamo nostro nostra nostri vostro questa questo prima dopo ancora sempre perché"
    .split(/[\s,]+/),
);
/** A word cut to its stem, lightly: five letters are enough to find "reconciled" in "reconcile". */
const stem = (w: string) => w.toLowerCase().normalize("NFC").slice(0, 5);
const contentWords = (s: string) =>
  (s.match(/\p{L}{5,}/gu) ?? []).filter((w) => !PLAIN.has(w.toLowerCase())).map(stem);

/** Reason clauses in `body` whose content words the person's texts and this turn's tool results do not hold. */
function inventedReasons(body: string, known: readonly string[]): string[] {
  const have = new Set(known.flatMap(contentWords));
  const bad: string[] = [];
  for (const m of body.matchAll(REASON)) {
    const words = [...new Set(contentWords(m[1] ?? ""))];
    const missing = words.filter((w) => !have.has(w));
    if (missing.length >= 2 && missing.length * 2 >= words.length) bad.push(`reason: "${m[0].trim()}"`);
  }
  return bad;
}

/**
 * What the letter says the person did or holds (QA, 31 Dec 2026: "I have
 * retained the original invoice for my records", which nobody had said). One
 * row per deed: the first person claiming it, and the words, in any of the
 * four languages, with which the person's own texts support it.
 */
const FIRST = "(?:\\b(?:I|we)\\b(?:\\s+(?:have|had|did|also|already|since|never|not|always|have\\s+not|haven't|didn't))*|\\b(?:ich\\s+habe|habe\\s+ich|wir\\s+haben|haben\\s+wir)\\b[^.,;!?\\n]{0,80}?|\\b(?:j['’]ai|je\\s+n['’]ai|nous\\s+avons|nous\\s+n['’]avons)\\b(?:\\s+(?:déjà|pas|jamais|aussi|également|toujours|bien))*|\\b(?:ho|abbiamo)\\b(?:\\s+(?:già|mai|anche|sempre|regolarmente))*)\\s*";
const DEEDS: readonly { deed: string; says: string; known: RegExp }[] = [
  { deed: "kept", says: "retained|kept|archived|aufbewahrt|behalten|aufgehoben|conservé|gardé|conservato|tenuto", known: /original|still\s+have|retain|\bke(?:ep|pt)\b|archiv|aufbewahr|behalt|aufgehoben|conserv|gard[ée]|tenut/i },
  { deed: "paid", says: "paid|settled|transferred|bezahlt|überwiesen|beglichen|payé|réglé|versé|pagato|versato|saldato", known: /\bpaid\b|settled|transferred|(?:made|sent|did)\b[^.\n]{0,20}\bpayment|bezahlt|überwiesen|beglichen|Zahlung[^.\n]{0,20}(?:gemacht|getätigt|ausgeführt)|payé|réglé|versé|paiement[^.\n]{0,20}(?:fait|effectué)|pagat|versat|saldat/i },
  { deed: "cancelled", says: "cancell?ed|terminated|gekündigt|storniert|widerrufen|résilié|annulé|disdetto|annullato", known: /cancel|terminat|kündig|stornier|widerruf|résili|annul|disdett/i },
  { deed: "returned", says: "returned|sent\\s+back|zurückgeschickt|zurückgesandt|zurückgegeben|retourné|renvoyé|restituito|rispedito", known: /return|sen[td]\s+back|zurück|retourn|renvoy|restitu|rispedit/i },
  { deed: "contacted", says: "contacted|called|phoned|telephoned|kontaktiert|angerufen|telefoniert|contacté|appelé|téléphoné|contattato|chiamato|telefonato", known: /contact|call|phon|kontakt|anruf|angerufen|telefon|appel|téléphon|contatt|chiam/i },
  { deed: "ordered", says: "ordered|subscribed|signed|bestellt|abonniert|unterschrieben|unterzeichnet|commandé|souscrit|signé|ordinato|sottoscritto|firmato", known: /order|subscri|sign|bestell|abonn|abo\b|unterschr|unterzeich|command|souscri|sottoscri|firmat|ordinat/i },
];
const CLAIMS = DEEDS.map((d) => ({ ...d, claim: new RegExp(`${FIRST}(?:${d.says})(?!\\p{L})`, "iu") }));
/** "The original invoice is in my possession", "liegt mir vor". */
const HOLDS = /\bin\s+(?:my|our)\s+(?:possession|records|files)\b|\bfor\s+(?:my|our)\s+records\b|\bliegt\s+(?:mir|uns)\b[^.!?\n]{0,60}\bvor\b|\ben\s+(?:ma|notre)\s+possession\b|\bin\s+(?:mio|nostro)\s+possesso\b/iu;

/** The sentences of `body` that claim a deed of the person's that their texts do not hold. */
export function inventedClaims(body: string, own: readonly string[]): string[] {
  const known = own.join("\n");
  return withoutPlaceholders(body)
    .split(/(?<=[.!?])\s+|\n+/)
    .map((s) => s.trim())
    .filter((s) => s && (CLAIMS.some((d) => d.claim.test(s) && !d.known.test(known)) || (HOLDS.test(s) && !HOLDS.test(known) && !CLAIMS[0]!.known.test(known))));
}

/** `body` without those sentences: the last resort when the model writes them again. */
export function withoutClaims(body: string, own: readonly string[]): string {
  let text = body;
  for (const claim of inventedClaims(body, own)) text = text.replace(claim, "").replace(/[ \t]{2,}/g, " ");
  return text.replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n");
}

/** Said to the model once when its letter claims such a deed. */
export function claimsRefusal(claims: readonly string[]): string {
  return `not stored: the person never said this: ${claims.slice(0, 3).map((c) => `"${c}"`).join(", ")}. State only what their words or documents say. Leave the sentence out and call draft_document again.`;
}

/** A referenced document and the date that follows it (en/de/fr/it). */
const DOCUMENT_DATE =
  /(?<![\p{L}])(?:(?:your|our|my|the)\s+(?:letter|e-?mail|invoice|message|notice|bill|statement|reminder)\s+(?:of|dated|from)|(?:Ihr(?:e|em|en)?|mein(?:e|em|en)?|unser(?:e|em|en)?)\s+(?:Schreiben|Brief|E-Mail|Rechnung|Nachricht|Mitteilung|Mahnung)\s+vom|(?:votre|ma|notre|la)\s+(?:lettre|courrier|facture|e-?mail|courriel|message|rappel)\s+du|(?:la\s+(?:sua|vostra|mia)|sua|vostra|mia)\s+(?:lettera|fattura|e-?mail|comunicazione|sollecito)\s+del)\s+([^\n]{4,40})/giu;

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
  const knownPeriods = periodsIn(known);
  for (const m of text.matchAll(PERIOD)) {
    const keys = periodKeys(m[1]!, m[2]!);
    if (keys.length && !keys.some((k) => knownPeriods.has(k))) bad.push(m[0].trim());
  }
  for (const m of body.matchAll(/\[([^\]\n]{1,60})\]/g)) if (guessedPlaceholder(m[1]!)) bad.push(m[0]);
  const knownDates = new Set([...datesIn(known.join("\n"), src.today), ...src.recordedDates, src.today]);
  for (const d of new Set(datesIn(text, src.today))) if (d < src.today && !knownDates.has(d)) bad.push(d);
  bad.push(...inventedReasons(text, known));
  // "Your letter of <date>": the letter's own date, from the person's texts; never today or a deadline (item 9a).
  const ownDates = new Set(datesIn(src.own.join("\n"), src.today));
  for (const m of text.matchAll(DOCUMENT_DATE)) {
    const d = datesIn(m[1]!, src.today)[0];
    if (d && !ownDates.has(d)) bad.push(d);
  }

  return [...new Set(bad)];
}

/** What the model is told when a draft is not stored for these. */
export function factsRefusal(values: readonly string[]): string {
  const list = values.slice(0, 5).join(", ");
  const guessed = values.some((v) => v.startsWith("["));
  const reasons = values.some((v) => v.startsWith("reason:"));
  return `not stored: ${list} ${values.length > 1 ? "are" : "is"} not in the person's documents or words; use a [placeholder] or ask${guessed ? ". A placeholder never holds a value or a period: use a placeholder for the missing fact, e.g. [REPLY DATE], or a date the person gave" : ""}${reasons ? ". Do not give reasons or motives the person did not state: leave the reason out" : ""}`;
}
