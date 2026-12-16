/**
 * The head and the signature of a letter, set by the server (round 4, item 3).
 *
 * Live, 7 Dec: a letter written on Monday 7 December was dated "11 December
 * 2026", the deadline; and it was signed "[Your Name]" over "[Your Address]".
 * The date line of the letter head is today in the letter's language, and
 * sender placeholders become the owner's account name (never the email), or
 * nothing.
 */

const MONTHS: Record<"en" | "de" | "fr" | "it", readonly string[]> = {
  en: ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"],
  de: ["Januar", "Februar", "März", "April", "Mai", "Juni", "Juli", "August", "September", "Oktober", "November", "Dezember"],
  fr: ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"],
  it: ["gennaio", "febbraio", "marzo", "aprile", "maggio", "giugno", "luglio", "agosto", "settembre", "ottobre", "novembre", "dicembre"],
};
type Lang = keyof typeof MONTHS;
const ALL = [...new Set(Object.values(MONTHS).flat())].sort((a, b) => b.length - a.length).join("|");
const EN = MONTHS.en.join("|");
/** "11. Dezember 2026", "11 December 2026", "December 11, 2026", "11.12.2026", "2026-12-11". */
const DATE_TEXT = new RegExp(
  `(\\d{1,2})(\\.?)(?:er)?\\s+(${ALL})\\s+(\\d{4})|(${EN})\\s+(\\d{1,2}),?\\s+(\\d{4})|(?<!\\d)(\\d{1,2})\\.(\\d{1,2})\\.(\\d{4})(?!\\d)|(?<!\\d)(\\d{4})-(\\d{2})-(\\d{2})(?!\\d)`,
  "iu",
);
/** What may stand next to the date on a date line: "Date:", "Zürich,", "Lausanne, le", "Bern, den". */
const LABEL_ONLY = /^(?:(?:Date|Datum|Data|Le)\s*:?)?\s*$/iu;
const PLACE_COMMA = /^[\p{L}][\p{L} .'’-]{0,40},\s*(?:den|le|il|am)?\s*$/iu;
/** Every word before the comma is a name or a place particle: "Please answer by Friday," is a sentence, not a place. */
const PARTICLE = /^(?:de|des|du|am|an|im|in|bei|ob|sur|sous|les|la|le)$/u;
const isPlace = (rest: string) =>
  PLACE_COMMA.test(rest) && rest.split(",")[0]!.trim().split(/\s+/).every((w) => /^\p{Lu}/u.test(w) || PARTICLE.test(w));
const SALUTATION =
  /^[ \t>*_]*(?:Dear\b|Hello\b|To whom it may concern|Sehr geehrte|Guten Tag\b|Liebe[rs]?\s|Madame|Monsieur|Mesdames|Bonjour\b|Gentil[ei]\b|Egregi[oa]\b|Spettabile\b|Buongiorno\b)/i;

function monthLang(word: string, dotted: boolean): Lang {
  const w = word.toLowerCase();
  const has = (l: Lang) => MONTHS[l].some((m) => m.toLowerCase() === w);
  if (dotted && has("de")) return "de";
  if (has("en")) return "en";
  if (has("de")) return "de";
  if (has("fr")) return "fr";
  return "it";
}

/** Today written as `found` writes its date. */
function asToday(found: RegExpExecArray, today: string): string {
  const [y, mo, d] = today.split("-").map(Number) as [number, number, number];
  if (found[3]) {
    const lang = monthLang(found[3], found[2] === ".");
    return lang === "de" ? `${d}. ${MONTHS.de[mo - 1]} ${y}` : `${d} ${MONTHS[lang][mo - 1]} ${y}`;
  }
  if (found[5]) return `${MONTHS.en[mo - 1]} ${d}, ${y}`;
  if (found[8]) {
    const pad = (n: number, like: string) => (like.length === 2 ? String(n).padStart(2, "0") : String(n));
    return `${pad(d, found[8])}.${pad(mo, found[9]!)}.${y}`;
  }
  return today;
}

/** The date line of the letter head (before the salutation, or in the first 6 lines) set to today. */
export function todayInLetterHead(body: string, today: string): string {
  const lines = body.split("\n");
  const salutation = lines.findIndex((l) => SALUTATION.test(l));
  const headEnd = salutation >= 0 ? salutation : Math.min(6, lines.length);
  for (let i = 0; i < headEnd; i++) {
    const found = DATE_TEXT.exec(lines[i]!);
    if (!found) continue;
    const rest = (lines[i]!.slice(0, found.index) + lines[i]!.slice(found.index + found[0].length)).trim().replace(/\.$/, "").trim();
    if (!LABEL_ONLY.test(rest) && !isPlace(rest)) continue;
    lines[i] = lines[i]!.slice(0, found.index) + asToday(found, today) + lines[i]!.slice(found.index + found[0].length);
    break;
  }
  return lines.join("\n");
}

/** Sender placeholders: the person's own name and address, which the model never knows. */
const SENDER_NAME = /\[(?:your[\s_-]+(?:full[\s_-]+)?name|name|ihr(?:e)?[\s_-]+(?:vollständiger[\s_-]+)?name|votre[\s_-]+nom(?:[\s_-]+complet)?|il[\s_-]+suo[\s_-]+nome|(?:la[\s_-]+)?sua[\s_-]+firma|your[\s_-]+signature)\]/giu;
const SENDER_ADDRESS =
  /\[(?:your[\s_-]+(?:(?:street|postal|full)[\s_-]+)?address|address|your[\s_-]+(?:city|postcode|zip(?:[\s_-]+code)?|phone(?:[\s_-]+number)?|e-?mail(?:[\s_-]+address)?|contact[\s_-]+details)|ihre?[\s_-]+(?:adresse|anschrift|telefonnummer|e-?mail(?:-adresse)?)|votre[\s_-]+(?:adresse|téléphone|e-?mail|courriel)|il[\s_-]+suo[\s_-]+(?:indirizzo|telefono|e-?mail))\]/giu;

/**
 * Sender placeholders replaced: the name with the account name when the turn
 * knows it, address lines dropped. Redaction tokens ([NAME-1]) are not
 * placeholders and stay: they are restored. A salutation line is never touched.
 */
export function fillSender(body: string, ownerName: string | undefined): string {
  const name = ownerName?.trim() ?? "";
  const out: string[] = [];
  for (const line of body.split("\n")) {
    if (SALUTATION.test(line)) {
      out.push(line);
      continue;
    }
    const had = SENDER_NAME.test(line) || SENDER_ADDRESS.test(line);
    SENDER_NAME.lastIndex = 0;
    SENDER_ADDRESS.lastIndex = 0;
    if (!had) {
      out.push(line);
      continue;
    }
    const filled = line.replace(SENDER_ADDRESS, "").replace(SENDER_NAME, name).replace(/\s{2,}/g, " ").trimEnd();
    // A line that held only placeholders (and punctuation) goes when nothing is left of it.
    if (/[\p{L}\p{N}]/u.test(filled)) out.push(filled.replace(/^[\s,;]+/, ""));
  }
  return out.join("\n").replace(/\n{3,}/g, "\n\n").replace(/^\s*\n/, "").trimEnd();
}
