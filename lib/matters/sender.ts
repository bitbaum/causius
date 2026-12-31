/**
 * Who signs a letter, and what is still missing from it.
 *
 * QA, 25 Dec 2026 (D2): two drafts were signed "Martin". The person never gave
 * a name; the incoming letter's greeting was "Dear Mr Martin". And the answer
 * said the draft held "placeholders for your name and address" when it held
 * none. So the server signs: a name the person did not give themselves becomes
 * a [placeholder], and what the answer says about placeholders is made true.
 */
import type { Locale } from "@/i18n/routing";
import { closingLineIndex, isSalutation, letterSpans, withoutClosingWords } from "./letters";
import { mapSentences } from "./legal-basis";

export type Missing = "name" | "address" | "email" | "phone" | "customer";

export const PLACEHOLDERS: Record<Locale, Record<Missing, string>> = {
  en: { name: "[Your name]", address: "[Your address]", email: "[Your email]", phone: "[Your phone number]", customer: "[Your customer number]" },
  de: { name: "[Ihr Name]", address: "[Ihre Adresse]", email: "[Ihre E-Mail]", phone: "[Ihre Telefonnummer]", customer: "[Ihre Kundennummer]" },
  fr: { name: "[Votre nom]", address: "[Votre adresse]", email: "[Votre e-mail]", phone: "[Votre numéro de téléphone]", customer: "[Votre numéro de client]" },
  it: { name: "[Il suo nome]", address: "[Il suo indirizzo]", email: "[La sua e-mail]", phone: "[Il suo numero di telefono]", customer: "[Il suo numero cliente]" },
};

const KIND: Record<Missing, RegExp> = {
  email: /e-?mail|courriel/i,
  // Not the "address" of an email address.
  address: /(?<!e-?mail[\s-])(?:\baddress|adresse\b|\bindirizzo)/i,
  name: /\bname\b|\bnamen?\b|\bnom\b|\bnome\b/i,
  phone: /\bphone|\btelefon|téléphone/i,
  customer: /\b(?:customer|client|account)\s+(?:number|no\b)|kundennummer|numéro\s+(?:de\s+)?client|numero\s+(?:di\s+)?cliente/i,
};
const KINDS = Object.keys(KIND) as Missing[];

/** One word of a name; a full stop belongs only to an initial or a title ("J.", "Dr."). */
const NAME_WORD = "(?:(?:\\p{Lu}|Dr|Prof|lic|Mag)\\.|\\p{Lu}[\\p{L}'’-]*)";
const NAME = `${NAME_WORD}(?:[ \\t]+(?:${NAME_WORD}|von|van|der|de|di|da|du)){0,4}`;
const INTRODUCES =
  "my\\s+name\\s+is|i\\s+am|i'm|sign(?:ed)?(?:\\s+(?:it|the\\s+letter))?\\s+(?:as|by|with)|ich\\s+hei(?:ss|ß)e|ich\\s+bin|mein\\s+name\\s+ist|je\\s+m['’]appelle|je\\s+suis|mon\\s+nom\\s+est|mi\\s+chiamo|sono|il\\s+mio\\s+nome\\s+è";
/** "My name is Anna Weber", in any case for the lead, with a capital for the name. */
const introductions = (text: string) =>
  [...text.matchAll(new RegExp(`(?<!\\p{L})(${INTRODUCES})[ \\t]+`, "giu"))]
    .map((m) => new RegExp(`^${NAME}`, "u").exec(text.slice(m.index! + m[0].length))?.[0])
    .filter((n): n is string => !!n);

const words = (s: string) => (s.match(/\p{L}[\p{L}'’-]+/gu) ?? []).map((w) => w.toLowerCase());

export interface Given {
  /** The account name, when the owner asked. */
  ownerName?: string;
  /** Words the person hides from the model: their own details. */
  hide: readonly string[];
  /** The person's own messages, never uploads. */
  messages: readonly string[];
}

/** What the person typed themselves: a pasted letter is somebody else's, from its salutation on. */
function ownWords(messages: readonly string[]): { plain: string[]; aroundLetters: string[] } {
  const plain: string[] = [];
  const aroundLetters: string[] = [];
  for (const text of messages) {
    const lines = text.split("\n");
    const at = lines.findIndex((l) => isSalutation(l));
    if (at < 0) plain.push(text);
    else {
      const end = letterSpans(text).at(-1)?.end;
      aroundLetters.push(lines.slice(0, at).join("\n"), end ? text.slice(end) : "");
    }
  }
  return { plain, aroundLetters };
}

function givenWords(given: Given): Set<string> {
  const { plain, aroundLetters } = ownWords(given.messages);
  return new Set([given.ownerName ?? "", ...given.hide, ...plain, ...aroundLetters.flatMap(introductions)].flatMap(words));
}

const NOT_A_NAME = /^(?:enclosures?|attachments?|beilagen?|anlagen?|annexes?|pièces?|allegat[oi]|cc|ps)\b/i;
const bare = (line: string) => line.replace(/^[\s>*_]+|[\s*_,]+$/g, "");
const looksLikeName = (line: string) => new RegExp(`^${NAME}$`, "u").test(line) && !NOT_A_NAME.test(line);
const isPlaceholder = (line: string) => /^\[[^\]\n]+\]$/.test(bare(line));
const POSTAL = /(?<!\d)\d{4,5}[ \t]+\p{Lu}\p{L}+|(?:strasse|straße|gasse|weg|platz|str\.)[ \t]+\d+|\b(?:rue|avenue|chemin|via|viale|piazza)\b.*\d|\b\d+[ \t]+\p{Lu}[\p{L} ]*(?:street|road|avenue|lane)\b/iu;

const placeholdersIn = (body: string) =>
  [...body.matchAll(/\[([^\]\n]{2,60})\]/g)].map((m) => m[1]!).filter((s) => /\p{L}/u.test(s) && !/^[A-Z]+(?:[-_][A-Z]+)*-\d+$/.test(s));
const kindsIn = (texts: readonly string[]) => KINDS.filter((k) => texts.some((t) => KIND[k].test(t)));

/**
 * The letter signed only with what the person gave. The name under the closing
 * stays when it is theirs; any other, or none, becomes a placeholder, and so
 * does the sender's address. A text that is not a letter is returned as it is.
 */
export function withSender(body: string, given: Given, lang: Locale): string {
  if (!letterSpans(body).length) return body;
  const own = givenWords(given);
  const theirs = (name: string) => words(name).length > 0 && words(name).every((w) => own.has(w));
  const p = PLACEHOLDERS[lang];

  const introduced = new RegExp(`((?<!\\p{L})(?:my\\s+name\\s+is|mein\\s+name\\s+ist|ich\\s+hei(?:ss|ß)e|je\\s+m['’]appelle|mon\\s+nom\\s+est|mi\\s+chiamo|il\\s+mio\\s+nome\\s+è)[ \\t]+)(\\p{L}[^\\n]*)`, "giu");
  const lines = body
    .replace(introduced, (whole, lead: string, rest: string) => {
      const name = new RegExp(`^${NAME}`, "u").exec(rest)?.[0];
      return !name || theirs(name) ? whole : `${lead}${p.name}${rest.slice(name.length)}`;
    })
    .split("\n");

  const closing = closingLineIndex(lines);
  if (closing < 0) return lines.join("\n");
  // "Kind regards, Martin" on one line.
  const tail = bare(withoutClosingWords(lines[closing]!).replace(/^[\s,]+/, ""));
  if (tail && looksLikeName(tail)) {
    lines[closing] = lines[closing]!.slice(0, lines[closing]!.lastIndexOf(tail)).trimEnd();
    lines.splice(closing + 1, 0, tail);
  }
  let at = lines.findIndex((l, i) => i > closing && l.trim());
  if (at < 0) {
    while (lines.length > closing + 1) lines.pop();
    at = lines.push(p.name) - 1;
  } else if (!isPlaceholder(lines[at]!)) {
    const name = bare(lines[at]!);
    if (!looksLikeName(name)) lines.splice(at, 0, p.name);
    else if (!theirs(name)) lines[at] = p.name;
  }

  // An address under the name that the person did not type is somebody else's to have given.
  const typed = ownWords(given.messages).plain.join("\n").toLowerCase();
  let address = kindsIn(placeholdersIn(lines.join("\n"))).includes("address");
  for (let i = at + 1; i < lines.length; i++) {
    if (!POSTAL.test(lines[i]!)) continue;
    if (typed.includes(bare(lines[i]!).toLowerCase())) address = true;
    else if (address) lines.splice(i--, 1);
    else {
      lines[i] = p.address;
      address = true;
    }
  }
  if (!address) lines.splice(at + 1, 0, p.address);
  return lines.join("\n");
}

/** Other facts a letter often leaves open. */
const OTHERS: readonly { is: RegExp; says: Record<Locale, string> }[] = [
  { is: /^(?:(?:your|ihr|votre|(?:il )?suo) )?(?:signature|unterschrift|firma)$/i, says: { en: "[Your signature]", de: "[Ihre Unterschrift]", fr: "[Votre signature]", it: "[La sua firma]" } },
  { is: /^(?:(?:your|ihr|votre|(?:il )?suo) )?(?:reason|grund|begründung|motif|raison|motivo)$/i, says: { en: "[Your reason]", de: "[Ihr Grund]", fr: "[Votre motif]", it: "[Il suo motivo]" } },
  { is: /^(?:date|datum|data)$/i, says: { en: "[Date]", de: "[Datum]", fr: "[Date]", it: "[Data]" } },
  { is: /^(?:place|ort|lieu|luogo)$/i, says: { en: "[Place]", de: "[Ort]", fr: "[Lieu]", it: "[Luogo]" } },
  { is: /^(?:reply (?:date|deadline)|antwortfrist|antwortdatum|date de réponse|data di risposta)$/i, says: { en: "[Reply date]", de: "[Antwortdatum]", fr: "[Date de réponse]", it: "[Data di risposta]" } },
  { is: /^(?:invoice (?:number|no\.?)|rechnungsnummer|numéro de (?:la )?facture|numero (?:di|della) fattura)$/i, says: { en: "[Invoice number]", de: "[Rechnungsnummer]", fr: "[Numéro de facture]", it: "[Numero di fattura]" } },
  { is: /^(?:(?:your )?(?:postal code|postcode|zip code|zip)(?:,? (?:and )?city)?|plz(?:,? (?:und )?ort)?|npa(?:,? (?:et )?localité)?|cap(?:,? (?:e )?località)?)$/i, says: { en: "[Postal code, city]", de: "[PLZ, Ort]", fr: "[NPA, localité]", it: "[CAP, località]" } },
];
/** "your name", "Ihre vollständige Adresse", "Votre nom": the sender's own detail, not "name of the contact". */
const SENDERS_OWN =
  /^(?:(?:my|your|meine?|ihre?|mon|ma|votre|vos|il (?:mio|suo)|la (?:mia|sua)|mio|mia|suo|sua)\s+)?(?:(?:full|complete|postal|vollständige[rs]?|complète?|postale|completo)\s+)?(?:name|address|e-?mail(?:\s+address)?|phone(?:\s+number)?|telephone(?:\s+number)?|customer\s+(?:number|no\.?)|adresse|e-?mail-?adresse|telefon(?:nummer)?|kundennummer|nom|courriel|téléphone|numéro\s+de\s+(?:téléphone|client)|nome|indirizzo|telefono|numero\s+(?:di\s+telefono|(?:di\s+)?cliente))(?:\s+(?:complet|complète|postale|completo))?$/iu;

/** The placeholders the letter holds, in the letter's own language (QA, 31 Dec 2026: "[Your name]" under a German letter). */
export function localPlaceholders(body: string, lang: Locale): string {
  return body.replace(/\[([^\]\n]{2,60})\](?!\()/g, (whole, inner: string) => {
    const text = inner.trim().replace(/[\s_]+/g, " ");
    if (SENDERS_OWN.test(text)) {
      const kind = KINDS.find((k) => KIND[k].test(text));
      if (kind) return PLACEHOLDERS[lang][kind];
    }
    return OTHERS.find((o) => o.is.test(text))?.says[lang] ?? whole;
  });
}

/** `kinds` added as placeholders at the end of the signature. */
function addPlaceholders(body: string, kinds: readonly Missing[], lang: Locale): string {
  const lines = body.split("\n");
  const closing = closingLineIndex(lines);
  if (closing < 0) return body;
  let at = lines.findIndex((l, i) => i > closing && l.trim());
  if (at < 0) at = lines.length - 1;
  while (lines[at + 1]?.trim()) at++;
  lines.splice(at + 1, 0, ...kinds.map((k) => PLACEHOLDERS[lang][k]));
  return lines.join("\n");
}

const CLAIMS = /\bplaceholders?\b|\bplatzhalter\w*|\bsegnaposto\b|\bespaces?\s+réservés?|\b(?:square\s+)?brackets\b|\beckige\w*\s+klammer\w*|\bcrochets\b|\bparentesi\s+quadre\b/iu;
const DENIES = /\b(?:no|without|kein\w*|ohne|aucun\w*|sans|nessun\w*|senza)\b/i;

const FILL_IN: Record<Locale, (list: string) => string> = {
  en: (l) => `Still to fill in: ${l}.`,
  de: (l) => `Noch auszufüllen: ${l}.`,
  fr: (l) => `À compléter : ${l}.`,
  it: (l) => `Da completare: ${l}.`,
};

/**
 * What the answer says of the draft's placeholders, made true: one it names
 * and the draft lacks is added to the draft; where that cannot be (the name is
 * known and filled in), the sentence lists what the draft really holds.
 */
export function truePlaceholders(
  answer: string,
  draft: string,
  o: { lang: Locale; answerLang: Locale },
): { answer: string; draft: string } {
  let text = draft;
  const letter = letterSpans(draft).length > 0;
  const said = mapSentences(answer, (s) => {
    if (!CLAIMS.test(s) || DENIES.test(s)) return s;
    const missing = kindsIn([s]).filter((k) => !kindsIn(placeholdersIn(text)).includes(k));
    // The signature always holds a name or its placeholder, so a missing one is filled in.
    const add = letter ? missing.filter((k) => k !== "name") : [];
    if (add.length) text = addPlaceholders(text, add, o.lang);
    const held = placeholdersIn(text);
    if (held.length && add.length === missing.length) return s;
    return held.length ? FILL_IN[o.answerLang](held.map((h) => `[${h}]`).join(", ")) : null;
  });
  return { answer: said, draft: text };
}

/** Told to the model with the stored draft, so that it describes what is there. */
export function placeholdersHeld(body: string): string {
  const held = [...new Set(placeholdersIn(body))];
  return held.length ? `It holds these placeholders and no others: ${held.map((h) => `[${h}]`).join(", ")}.` : "It holds no placeholders.";
}
