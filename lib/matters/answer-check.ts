/**
 * What an agent's final answer must not do, checked by the server rather than
 * hoped for in a prompt.
 *
 * Found on the live site (2026-10-22): a free model answered a rent-increase
 * question without calling a single tool — and wrote the calls it should have
 * made into the answer as text ("update_matter(…)", "record_deadline(…)").
 * Nothing was searched, no deadline was recorded, and the rules it stated had
 * no source. Every sentence looked finished. That is the fabrication path the
 * product promises not to take, so it is caught here, mechanically:
 *
 *   narrated   — tool calls written out instead of made (as name(…), as a
 *                TOOL line, or as JSON naming the tool), or an answer that
 *                is only the loop's own note of a call ("(called web_search)"),
 *                which a model copies from the conversation as its answer
 *
 * Tried and withdrawn the same day: giving the model ai-kit's
 * TEXT_TOOL_PROTOCOL_HINT. With it, the chain's models (all of which call
 * natively) switched to text calls and then answered "(called note_fact)"; the
 * real-model Agent check went from passing to failing. Without it, it passes.
 *   unsourced  — a rule of law stated in a turn that consulted no source
 *   language   — an answer plainly written in another language than the
 *                reader's (Agent check, 2026-10-22: an English question was
 *                answered in German after the agent read German statutes)
 *   unrecorded — a deadline date given in the answer while the matter holds
 *                no deadline: the Agent check saw a model compute "4 November
 *                2026" correctly and never call record_deadline, so the
 *                reminder the person relies on was never set
 *
 * The agent gets a precise correction (at most two per turn, each answered by
 * the next model in the chain) and tries again; an answer still failing is
 * stored with a visible "unverified" step, never silently.
 */
import { stripToolCallLines } from "@bitbaum/ai-kit";
import { datesIn, statedDeadlineDates, weekdayIndex, weekdayOfName } from "../dates";
import { hasMarkup, stripMarkup } from "./tool-markup";
import { letterBlocks, replaceLetters } from "./letters";
import { toneProblems, toneRewrite, type ToneProblem } from "./tone";

export { datesIn };

export type AnswerProblem =
  | "narrated"
  | "unsourced"
  | "unsupported"
  | "unrecorded"
  | "language"
  | "unresearched"
  | "tone"
  | "unresearched_law"
  | "uncited"
  | "today"
  | "untitled"
  | "past_unrecorded"
  | "invented_date"
  | "undrafted"
  | "questions"
  | "chips";

/**
 * The person asks for a letter, an email or a reply to be written (or taps the
 * "Draft reply" button, whose label in each language matches too). Round 5,
 * item 1: that is answered with the draft itself, from the facts already given.
 */
export const DRAFT_ASK =
  /\b(?:draft|write|compose|prepare)\b[^.?!\n]{0,40}\b(?:letters?|e-?mails?|repl(?:y|ies)|response|objection|complaint|message)\b|\b(?:letters?|e-?mails?|repl(?:y|ies))\b[^.?!\n]{0,20}\b(?:draft|please)\b|\bdraft\s+(?:a\s+|the\s+|my\s+)?repl|\b(?:entwirf|entwerfen|entwerfe|verfass\w*|schreib\w*|formulier\w*)\b[^.?!\n]{0,40}\b(?:brief|e-?mail|antwort|schreiben|einspruch|mail)\b|\bantwort\s+entwerfen|\b(?:rédige\w*|rediger|rédiger|écri\w+|prépar\w+)\b[^.?!\n]{0,40}\b(?:lettre|courriel|e-?mail|réponse|reponse|opposition|courrier)\b|\b(?:redigere|redigi|scriv\w+|prepar\w+|bozza)\b[^.?!\n]{0,40}\b(?:lettera|e-?mail|risposta|opposizione|bozza)\b/i;

/** Words that mark one language in a short suggested reply, and no other of the four. */
const CHIP_WORDS: Record<string, readonly string[]> = {
  en: ["i", "i'm", "my", "want", "refund", "let", "me", "explain", "more", "cancelled", "canceled", "switzerland", "what", "how", "please", "the", "and", "is", "yes", "no"],
  de: ["ich", "bin", "mein", "meine", "möchte", "will", "rückerstattung", "erklären", "mehr", "gekündigt", "schweiz", "was", "wie", "bitte", "der", "die", "das", "und", "ist", "ja", "nein", "habe", "lass", "mich"],
  fr: ["je", "suis", "mon", "ma", "veux", "remboursement", "laisse", "expliquer", "plus", "résilié", "annulé", "suisse", "comment", "quoi", "oui", "non", "le", "les", "et", "est", "j'ai", "j'habite"],
  it: ["io", "sono", "mio", "mia", "voglio", "rimborso", "lasciami", "spiegare", "più", "disdetto", "svizzera", "come", "cosa", "sì", "si", "il", "gli", "e", "è", "ho", "abito"],
};

/**
 * The language the suggested replies are plainly written in, or null when they
 * are too short or mixed. They follow the reader's language like the answer.
 */
export function chipsLanguage(replies: readonly string[]): string | null {
  const words = replies.join(" ").toLowerCase().match(/[\p{L}']+/gu) ?? [];
  if (words.length < 4) return null;
  const scores = Object.entries(CHIP_WORDS)
    .map(([lang, list]) => [lang, words.filter((w) => list.includes(w)).length] as const)
    .sort((a, b) => b[1] - a[1]);
  const [best, second] = scores;
  return best![1] >= 2 && best![1] >= 2 * second![1] ? best![0] : null;
}

/** Questions an answer puts to the person, outside any fenced block (the suggested replies). */
export function questionsAsked(text: string): number {
  return (text.replace(/```[\s\S]*?(?:```|$)/g, "").match(/\?(?=\s|$|["»”)*_])/g) ?? []).length;
}

const TODAY_WORD = /\b(?:today|heute|oggi)\b|\baujourd'hui/gi;
const TODAY_LEAD = /^\s*(?:ist|is|war|was|est|è|,|:|\(|[-–])?\s*(?:(?:der|den|le|il)\s+)?/i;

/**
 * An answer that says today is another day than today (live, 7 Dec: "today
 * is Sunday 2026-12-06" on a Monday, copied from the history). Only the
 * weekday or date right after the word for today counts.
 */
export function wrongToday(text: string, today: string): boolean {
  for (const m of text.matchAll(TODAY_WORD)) {
    const after = text.slice(m.index! + m[0].length, m.index! + m[0].length + 80).replace(TODAY_LEAD, "");
    const word = /^\p{L}+/u.exec(after);
    const day = word ? weekdayOfName(word[0]) : null;
    if (day !== null && day !== weekdayIndex(today)) return true;
    const rest = day !== null ? after.slice(word![0].length).replace(/^[\s,]*(?:(?:der|den|le|il)\s+)?/i, "") : after;
    if (/^\d/.test(rest)) {
      const date = datesIn(rest.slice(0, 32), today)[0];
      if (date && date !== today) return true;
    }
  }
  return false;
}

/** The person's current message asks for the rules or the law (en/de/fr/it). */
export const ASKS_LAW =
  /\b(?:cite|rules?|legal\s+basis|which\s+law|statutes?|articles?|Rechtsgrundlage|Gesetz\w*|Artikel|Bestimmung\w*|base\s+légale|loi|base\s+giuridica|legge|norma)\b/i;
/** An answer that says which law does or does not apply: a statement of law, sourced or not. */
const STATES_LAW_APPLIES =
  /\b(?:statute|law|Gesetz|loi|legge)\b[^.]{0,60}\b(?:does\s+not|doesn't|not)\s+apply|rather\s+than\s+(?:Swiss|Liechtenstein)\s+(?:law|statute)|not\s+a\s+regulated|kein(?:e)?\s+gesetzlich|ne\s+s'applique\s+pas|non\s+si\s+applica/i;
/** Places where the law reader reads the law in force. */
const READS_LAW = /^(?:CH|LI)(?:-|$)/;

/**
 * An answer that says it found no source (QA, 7 Dec: "could not locate a
 * specific provision ... based on general commercial practice"): honest, and
 * shown with the unverified label.
 */
const NO_SOURCE =
  /\b(?:could\s+not|couldn't|was\s+not\s+able\s+to|unable\s+to)\s+(?:locate|find|verify)\b|\bno\s+specific\s+provision\b|\bgeneral\s+(?:commercial\s+)?practice\b|\bnot\s+able\s+to\s+verify\b|\bkonnte\s+(?:ich\s+)?kein\w*\b[^.]{0,60}\bfinden\b|\bkonnte\b[^.]{0,80}\bnicht\s+(?:überprüfen|verifizieren|bestätigen|finden)\b|\bkeine\s+konkrete\s+Bestimmung\b|\ballgemeine[nr]?\s+Praxis\b|\bn'ai\s+pas\s+trouvé|\bn'ai\s+pas\s+pu\s+(?:vérifier|trouver|confirmer)\b|\baucune\s+disposition\b|\bpratique\s+générale\b|\bnon\s+ho\s+trovato\b|\bnon\s+ho\s+potuto\s+(?:verificare|trovare|confermare)\b|\bnessuna\s+disposizione\b|\bprassi\s+generale\b/i;

export function admitsNoSource(text: string): boolean {
  return NO_SOURCE.test(text);
}

/** Escalation advice in the answer's own words (outside a letter): bodies, dispute teams, consumer protection. */
const ESCALATION_ADVICE =
  /\bescalat\w*|\bconsumer[\s-]+protection\b|\b(?:billing[\s-]+)?dispute[\s-]+(?:team|department|process|resolution)\b|\bsmall[\s-]+claims\b|\beskalier\w*|\bkonsumentenschutz\b|\bverbraucherschutz\b|\bstreit(?:beilegung|schlichtung)\w*|\bescalad\w*|\bprotection\s+des\s+consommateurs\b|\bservice\s+des\s+litiges\b|\btutela\s+dei\s+consumatori\b|\bufficio\s+(?:contestazioni|controversie)\b/i;
/** The person's message asks about escalation, a regulator, a complaint or a court. */
const ASKS_ESCALATION =
  /escalat|regulator|ombuds|complain|consumer|court|small[\s-]+claims|sue\b|eskalier|aufsicht|beschwerde|konsumentenschutz|gericht|klage|schlichtung|escalad|régulateur|médiateur|plainte|consommat|tribunal|reclamo|mediatore|vigilanza|consumator|tribunale/i;

/**
 * The tone of an answer (live, 7 Dec): a letter written into the answer is held
 * to a letter's tone, and the answer's own advice does not list escalation
 * bodies or dispute teams unless the person asked about escalation.
 */
export function answerTone(
  text: string,
  turn: { own?: readonly string[]; ownMessage?: string },
): { letter: ToneProblem[]; advice: string[] } {
  const letter = letterBlocks(text).flatMap((b) => toneProblems(b.text, { own: turn.own, hints: true }));
  const advice: string[] = [];
  if (!ASKS_ESCALATION.test(turn.ownMessage ?? "")) {
    const hit = ESCALATION_ADVICE.exec(replaceLetters(text, () => ""));
    if (hit) advice.push(hit[0]);
  }
  return { letter, advice };
}

/** What the model is told when its answer fails the tone check. */
export function answerToneRepair(found: { letter: ToneProblem[]; advice: string[] }): string {
  const lines: string[] = [];
  if (found.letter.length) lines.push(toneRewrite(found.letter).replace(/^not stored: /, "The letter in your answer is not accepted: "));
  if (found.advice.length)
    lines.push(`Your advice mentions "${found.advice[0]}", but the person did not ask about escalation. Leave escalation, consumer protection and dispute teams out of your answer; give the next practical step instead.`);
  return lines.join("\n");
}

/** A statement of law: an article, a paragraph sign, a Swiss/Liechtenstein code or collection number. */
const CITES_LAW =
  /(?:\b[Aa]rt(?:ikel|icle|icolo|ículo|\.)\s*\d|§\s*\d|\b(?:OR|ZGB|StGB|SchKG|ZPO|DBG|StHG|AIG|ATSG|CO|CC|CPC|LP|PGR|ABGB)\b\s*(?:Art\.?\s*)?\d|\bSR\s*\d{3}|\bLGBl\.?\s*\d)/;

const MONTHS =
  "Jan(?:uary|uar)?|Feb(?:ruary|ruar)?|M(?:ar(?:ch)?|ärz)|Apr(?:il)?|Ma[iy]|June?|Juni|July?|Juli|Aug(?:ust)?|Sep(?:tember)?|O[ck]t(?:ober)?|Nov(?:ember)?|De[cz](?:ember)?|janvier|février|mars|avril|mai|juin|juillet|août|septembre|octobre|novembre|décembre|gennaio|febbraio|marzo|aprile|maggio|giugno|luglio|agosto|settembre|ottobre|novembre|dicembre";
/** A calendar date: "4 November 2026", "4. November 2026", "04.11.2026", "2026-11-04". */
const DATE = new RegExp(
  `\\b\\d{1,2}\\.?\\s*(?:${MONTHS})\\.?\\s+\\d{4}\\b|\\b\\d{1,2}\\.\\d{1,2}\\.\\d{4}\\b|\\b\\d{4}-\\d{2}-\\d{2}\\b`,
  "i",
);
const DEADLINE_WORD = /\b(?:deadline|Frist|délai|termine|scadenza)/i;
/** Operational instructions also need a source; legal citations are only one kind of factual claim. */
const OPERATIONAL_CLAIM = /\b(?:click|select|open|go to|navigate|in the (?:Google|Cloud|AI Studio|billing|console)|export|audit log|API key|spend cap|monthly cap|quota|usage dashboard|billing account|support case)\b/i;
/**
 * What a party must, may or is entitled to do, in plain words (en/de/fr/it).
 * Broad on purpose: an answer that explains a refund policy or a consumer
 * right states a rule even with no article number in it.
 */
const DUTY_OR_RIGHT = new RegExp(
  [
    "entitled", "right\\s+to", "rights?\\b", "must\\b", "obliged", "required\\s+to", "refund", "polic(?:y|ies)", "terms\\b", "cancel", "withdraw", "warranty", "guarantee", "liable", "notice\\s+period", "dispute", "chargeback",
    "Anspruch", "Ansprüche", "Recht(?:e|en)?\\b", "Frist", "muss\\b", "müssen", "verpflichtet", "Rückerstattung", "Erstattung", "kündig", "Widerruf", "Gewährleistung", "Garantie", "Haftung", "Bedingungen",
    "droit", "délai", "doit\\b", "doivent", "remboursement", "résili", "rétractation", "garantie", "conditions\\s+(?:générales|d'utilisation)", "obligé", "litige",
    "diritto", "diritti", "termine", "deve\\b", "devono", "rimborso", "recesso", "disdett", "garanzia", "condizioni", "obbligat", "controversia",
  ].join("|"),
  "i",
);
const SOURCE_CITATION = /\[(\d+)\]/g;

/**
 * A right or a duty stated as the law's (en/de/fr/it): "under Swiss law",
 * "you are entitled to", "Anspruch auf", "vous avez droit", "ha diritto".
 */
const DUTY_AS_LAW =
  /\b(?:under|according\s+to|by)\s+(?:(?:Swiss|Liechtenstein|the|applicable|consumer|contract)\s+)*(?:law|statute|code|legislation)\b|\b(?:legally|by\s+law)\s+(?:entitled|obliged|required|bound)\b|\bentitled\s+to\b|\b(?:legal|statutory)\s+(?:right|claim|obligation|duty|deadline|time\s+limit)\b|\bthe\s+law\s+(?:requires|provides|says|entitles|obliges)\b|\b(?:gem(?:ä|ae)ss|gemäß|nach)\s+(?:dem\s+)?(?:Schweizer\s+|schweizerischem\s+)?(?:Recht|Gesetz)\b|\bgesetzlich\w*|\bAnspruch\s+auf\b|\brechtlich\s+(?:verpflichtet|zustehen)|\bselon\s+(?:la\s+)?(?:loi|droit)\b|\ben\s+vertu\s+(?:de\s+la\s+loi|du\s+droit)|\b(?:avez|a)\s+(?:le\s+)?droit\s+(?:à|au|de)\b|\blégalement\b|\bla\s+loi\s+(?:prévoit|exige|oblige)\b|\bai\s+sensi\s+(?:di\s+legge|della\s+legge|del|dell)|\bper\s+legge\b|\bha\s+(?:il\s+)?diritto\b|\blegalmente\b|\bla\s+legge\s+(?:prevede|richiede|obbliga)\b/i;

/**
 * The answer makes a legal claim: it cites the law, says which law applies, or
 * states a right or duty as the law's. Only then does it need a citation or the
 * unverified label (round 4, item 12): practical letters and advice need neither.
 */
export function makesLegalClaim(text: string): boolean {
  return CITES_LAW.test(text) || STATES_LAW_APPLIES.test(text) || DUTY_AS_LAW.test(text);
}

/** Words common in running text of each interface language, and rare in the others. */
const FUNCTION_WORDS: Record<string, readonly string[]> = {
  en: ["the", "and", "you", "your", "is", "are", "to", "of", "with", "this", "that", "for", "not", "can"],
  de: ["der", "die", "das", "und", "ist", "sie", "ihre", "nicht", "mit", "den", "dem", "zu", "eine", "werden", "können"],
  fr: ["le", "la", "les", "et", "est", "vous", "votre", "pas", "avec", "des", "une", "que", "pour", "dans"],
  it: ["il", "la", "le", "e", "è", "di", "che", "non", "con", "una", "per", "del", "della", "lei"],
};

/**
 * The language an answer is plainly written in, or null when it is short or
 * mixed. Quoted text (a letter's own words, a statute) does not count.
 */
export function answerLanguage(text: string): string | null {
  const own = text
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/«[^»]*»|„[^“”]*[“”]|"[^"]*"|“[^”]*”/g, " ")
    .replace(/^>.*$/gm, " ");
  const words = own.toLowerCase().match(/\p{L}+/gu) ?? [];
  if (words.length < 40) return null;
  const scores = Object.entries(FUNCTION_WORDS)
    .map(([lang, list]) => [lang, words.filter((w) => list.includes(w)).length] as const)
    .sort((a, b) => b[1] - a[1]);
  const [best, second] = scores;
  return best![1] >= 8 && best![1] >= 2 * second![1] ? best![0] : null;
}

/** Pasted letters and in-product actions do not set the conversation language. */
export function messageLanguage(text: string): string | null {
  const opening = text.trim().split(/\n\s*\n/, 1)[0] ?? "";
  if (text.startsWith("Please rewrite the draft '") || /^\s*(?:dear |sehr geehrt|madame,|monsieur,|gentile )/i.test(text)) return null;
  return answerLanguage(opening) ?? (opening.length <= 160 ? chipsLanguage([opening]) : null);
}

/**
 * A draft written in a language the reader does not read (live, 6 Dec: an
 * English letter came back in German under an English interface). Allowed: the
 * interface language, the language of the person's own message, or another
 * language the model names with a one-line reason (a German-speaking authority).
 * Returns the language found when the draft must be rewritten, else null.
 */
export function draftLanguageProblem(
  body: string,
  turn: { locale?: string; ownMessage?: string; language?: string; reason?: string },
): string | null {
  if (!turn.locale) return null;
  const found = answerLanguage(body);
  if (!found || found === turn.locale) return null;
  if (turn.ownMessage && answerLanguage(turn.ownMessage) === found) return null;
  if (turn.language && (turn.reason ?? "").trim().length >= 8) return null;
  return found;
}

/** What the model is told when a draft is in another language than the reader's, without a reason. */
export function draftLanguageRewrite(found: string, readerLanguage: string): string {
  return `not stored: the draft is written in ${found.toUpperCase()}, but the person reads ${readerLanguage}. Write it again in ${readerLanguage}. Only if the person asked for another language, or the recipient clearly needs it (for example a German-speaking authority), call draft_document again with language and a one-line reason, and say so in one line in your answer.`;
}

const PERIOD_NUMBER: Record<string, number> = {
  one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, ten: 10, fourteen: 14, thirty: 30,
  zwei: 2, drei: 3, vier: 4, fünf: 5, sieben: 7, zehn: 10, vierzehn: 14, dreissig: 30, dreißig: 30,
  deux: 2, trois: 3, quatre: 4, cinq: 5, sept: 7, dix: 10, quinze: 15, trente: 30,
  due: 2, tre: 3, quattro: 4, cinque: 5, sette: 7, dieci: 10, quindici: 15, trenta: 30,
};
/** A relative period: "within 2 days", "innerhalb von 10 Tagen", "sous 5 jours", "entro 3 giorni", "2 days". */
const PERIOD = new RegExp(
  `(?<![\\p{L}\\p{N}])(?:(?:within|in|innerhalb\\s+von|binnen|dans\\s+les|sous|d'ici|entro|tra|fra)\\s+)?(\\d{1,3}|${Object.keys(PERIOD_NUMBER).join("|")})\\s+(?:(?:business|working|calendar)\\s+)?(days?|weeks?|months?|(?:Arbeits)?[Tt]ag(?:e|en)?|[Ww]ochen?|[Mm]onat(?:e|en)?|jours?(?:\\s+ouvrables)?|semaines?|mois|giorni(?:\\s+lavorativi)?|settimane|mesi)(?![\\p{L}])`,
  "giu",
);
/** "By 2026-12-14", "bis 14.12.2026": a date given as a target, with its lead word. */
const DATE_LEAD = /(?:\b(?:by|until|before|on|bis|vor|am|avant|d'ici\s+au|le|entro\s+il|entro|il)\s+)?/;
/** A line that names the rule a date or period is computed from. */
const RULE_ON_LINE = /\b(?:deadline|Frist|délai|termine|scadenza|Art\.|article|Artikel|articolo|rule|Regel|règle|regola|recorded|erfasst|enregistr\w*|registrat\w*)\b/i;
/** Checklist and next-step lines: list items, and lines that open with a date or period. */
const STEP_LINE = /^\s*(?:[-*•]|\d+[.)]|\[[ x]\])\s+|^\s*(?:within|by|until|innerhalb|bis|binnen|dans|sous|d'ici|avant|entro)\b/i;

const periodKey = (n: string, unit: string) => {
  const count = /^\d+$/.test(n) ? Number(n) : PERIOD_NUMBER[n.toLowerCase()];
  const u = unit.toLowerCase();
  const kind = /^(?:week|woche|semaine|settiman)/.test(u) ? "w" : /^(?:month|monat|mois|mes)/.test(u) ? "m" : "d";
  return `${count}${kind}`;
};

/** Checklist lines (outside letters) with a date or period nobody stated and no rule named on the line (item 9c). */
export function inventedDateLines(
  text: string,
  turn: { own?: readonly string[]; itemDates?: readonly string[]; today?: string },
): string[] {
  if (!turn.itemDates) return [];
  const today = turn.today ?? "0000-00-00";
  const own = (turn.own ?? []).join("\n");
  const ownDates = new Set([...datesIn(own, today), ...turn.itemDates, today]);
  const ownPeriods = new Set([...own.matchAll(PERIOD)].map((m) => periodKey(m[1]!, m[2]!)));
  const bad: string[] = [];
  for (const line of replaceLetters(text, () => "").split("\n")) {
    if (!STEP_LINE.test(line) || RULE_ON_LINE.test(line)) continue;
    const dates = datesIn(line, today).filter((d) => !ownDates.has(d));
    const periods = [...line.matchAll(PERIOD)].filter((m) => !ownPeriods.has(periodKey(m[1]!, m[2]!)));
    if (dates.length || periods.length) bad.push(line);
  }
  return bad;
}

/** The same lines with the invented date or period taken out: what is stored when the repair did not help. */
export function withoutInventedDates(
  text: string,
  turn: { own?: readonly string[]; itemDates?: readonly string[]; today?: string },
): string {
  const bad = new Set(inventedDateLines(text, turn));
  if (!bad.size) return text;
  const today = turn.today ?? "0000-00-00";
  return text
    .split("\n")
    .map((line) => {
      if (!bad.has(line)) return line;
      const bullet = /^\s*(?:[-*•]|\d+[.)]|\[[ x]\])\s+/.exec(line)?.[0] ?? "";
      let rest = line.slice(bullet.length).replace(PERIOD, "");
      for (const d of new Set(datesIn(rest, today))) {
        // Remove the written date that resolves to d, with its lead word.
        for (const raw of rest.match(/\b\d{4}-\d{2}-\d{2}\b|\b\d{1,2}\.\d{1,2}\.\d{4}\b|\b\d{1,2}\.?\s+\p{L}+\.?(?:\s+\d{4})?/gu) ?? [])
          if (datesIn(raw, today).includes(d)) rest = rest.replace(new RegExp(`${DATE_LEAD.source}${raw.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`, "i"), "");
      }
      rest = rest.replace(/^[\s:,;–—-]+/, "").replace(/\s{2,}/g, " ");
      rest = rest.replace(/^(?:within|by|until|innerhalb|bis|binnen|dans|sous|d'ici|avant|entro)\b[\s:,;–—-]*/i, "");
      return `${bullet}${rest.charAt(0).toUpperCase()}${rest.slice(1)}`;
    })
    .join("\n");
}

export function answerProblems(
  text: string,
  turn: {
    toolNames: readonly string[];
    sources: number;
    /**
     * Research that can stand behind a statement: read_page of a usable page,
     * search_law hits and read_law (round 4, item 1). Web search hits are only
     * consulted. Defaults to `sources`.
     */
    researched?: number;
    /** Deadlines in the matter (legacy, count-based); used only when `recorded` is not given. */
    deadlines?: number;
    locale?: string;
    /**
     * Date-based check. `recorded`: the dates of the matter's deadline items.
     * `stated`: dates the person's own words and documents give as a time
     * limit. Any of them still ahead of `today` with no deadline item is
     * reported by `missingDates`.
     */
    recorded?: readonly string[];
    stated?: readonly string[];
    today?: string;
    /** The turn stored a draft or recorded a deadline. */
    acted?: boolean;
    /** The person's message asks for a letter or email, and whether a draft was stored this turn. */
    draftAsked?: boolean;
    drafted?: boolean;
    /** The suggested replies the answer ends with: they follow the reader's language, unless the person wrote in another. */
    replies?: readonly string[];
    /** Research is possible this turn: search or the law reader is reachable. */
    canResearch?: boolean;
    /** The person's own texts (excuse an accusation word) and their current message (may ask about escalation). */
    own?: readonly string[];
    ownMessage?: string;
    /** The matter's jurisdiction; with `canReadLaw` and `lawRead`, whether the law must be read. */
    jurisdiction?: string | null;
    canReadLaw?: boolean;
    /** read_law or search_law returned text this turn. */
    lawRead?: boolean;
    /** The matter still has no title or summary of its own, and this turn did not call update_matter. */
    untitled?: boolean;
    /** Past time limits the text new in this turn states, with no item on that date; asked about once. */
    pastStated?: readonly string[];
    /** Dates of the matter's items (deadlines and tasks); with them, checklist dates are checked (item 9c). */
    itemDates?: readonly string[];
  },
): AnswerProblem[] {
  const problems: AnswerProblem[] = [];
  const researched = turn.researched ?? turn.sources;
  const names = turn.toolNames.map((n) => n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|");
  const narrated = new RegExp(
    `\\b(?:${names})\\s*\\(|[:=]\\s*"(?:${names})"|^\\s*(?:\\*\\*)?TOOL(?:\\*\\*)?\\s*[:=]`,
    "m",
  );
  if ((names && narrated.test(text)) || /^\s*\(called [\w, ]+\)\s*$/.test(text) || hasMarkup(text)) problems.push("narrated");
  if (researched === 0 && CITES_LAW.test(text)) problems.push("unsourced");
  const citesAvailableSource = [...text.matchAll(SOURCE_CITATION)].some(
    (match) => Number(match[1]) >= 1 && Number(match[1]) <= turn.sources,
  );
  if (OPERATIONAL_CLAIM.test(text) && !citesAvailableSource) problems.push("unsupported");
  // Nothing was read, yet the turn drafted, recorded a deadline, or told the
  // person what a party must or is entitled to: the model never researched
  // (live, 6 Dec: a billing dispute, no step but record_deadline and two drafts).
  if (
    researched === 0 &&
    turn.canResearch &&
    !problems.includes("unsourced") &&
    !problems.includes("unsupported") &&
    (turn.acted || ((text.match(/\p{L}+/gu) ?? []).length > 60 && DUTY_OR_RIGHT.test(text) && makesLegalClaim(text)))
  )
    problems.push("unresearched");
  if (missingDates(text, turn).length > 0) problems.push("unrecorded");
  if (turn.locale) {
    const lang = answerLanguage(text);
    if (lang && lang !== (messageLanguage(turn.ownMessage ?? "") ?? turn.locale)) problems.push("language");
  }
  // A Swiss or Liechtenstein matter where the person asks for the rules, or the
  // answer says which law applies: the law itself must be read (live, 7 Dec:
  // "rather than Swiss statute", with the provider's billing page as the only source).
  if (
    turn.jurisdiction &&
    READS_LAW.test(turn.jurisdiction) &&
    turn.canReadLaw &&
    turn.lawRead === false &&
    (ASKS_LAW.test(turn.ownMessage ?? "") || STATES_LAW_APPLIES.test(text))
  )
    problems.push("unresearched_law");
  // Duties and rights stated with sources at hand, but no [n] at all.
  if (
    researched > 0 &&
    (text.match(/\p{L}+/gu) ?? []).length > 40 &&
    DUTY_OR_RIGHT.test(text) &&
    makesLegalClaim(text) &&
    ![...text.matchAll(SOURCE_CITATION)].length
  )
    problems.push("uncited");
  const tone = answerTone(text, turn);
  if (tone.letter.length || tone.advice.length) problems.push("tone");
  if (turn.today && wrongToday(text, turn.today)) problems.push("today");
  if (turn.untitled) problems.push("untitled");
  if (turn.pastStated?.length) problems.push("past_unrecorded");
  if (inventedDateLines(text, turn).length) problems.push("invented_date");
  // Chips in English on a German page (QA, 17 Dec). The person's own language wins when they wrote in another.
  if (turn.locale && turn.replies?.length) {
    const lang = chipsLanguage(turn.replies);
    const own = messageLanguage(turn.ownMessage ?? "");
    if (lang && lang !== (own ?? turn.locale)) problems.push("chips");
  }
  // A draft was asked for and none was written (QA, 17 Dec: four questions, then "I need a few details").
  if (turn.draftAsked && turn.drafted === false) problems.push("undrafted");
  // After a draft, at most one question.
  if (turn.drafted && questionsAsked(text) > 1) problems.push("questions");
  return problems;
}

/**
 * Dates that should be a deadline and are not. A date the person stated as a
 * time limit (still ahead) with no deadline item; and, when the matter holds
 * no deadline at all, a date the answer itself gives next to a deadline word.
 * A date that is already past is a note, never a missing deadline.
 */
export function missingDates(
  answer: string,
  turn: { deadlines?: number; recorded?: readonly string[]; stated?: readonly string[]; today?: string },
): string[] {
  if (!turn.recorded) return turn.deadlines === 0 && DEADLINE_WORD.test(answer) && DATE.test(answer) ? ["a date in your answer"] : [];
  const today = turn.today ?? "0000-00-00";
  const have = new Set(turn.recorded);
  const missing = new Set((turn.stated ?? []).filter((d) => d >= today && !have.has(d)));
  if (turn.recorded.length === 0)
    for (const d of statedDeadlineDates(answer, today)) if (d >= today && !have.has(d)) missing.add(d);
  return [...missing].sort();
}

/** The correction the agent is sent, one sentence per problem. Written for the model. */
export function repairPrompt(
  problems: readonly AnswerProblem[],
  reader?: { language: string },
  dates: readonly string[] = [],
  extra: { tone?: string; today?: string; past?: readonly string[] } = {},
): string {
  const lines = problems.map((p) =>
    p === "invented_date"
      ? "Your checklist or next steps give a date or a period (\"within 2 days\", \"by 2026-12-14\") that is not in the person's documents, not a recorded date, and not computed from a rule named on the same line: drop it or name the rule it comes from (for example \"2 days before the recorded deadline of 11 Dec\")."
      : p === "past_unrecorded"
      ? `The new text states ${extra.past?.length ? extra.past.join(", ") : "a date"}, which has passed, and no item has that date. If this was a time limit, call record_deadline with passed: true; if it is an event date (a payment or a collection), call note_fact. Then answer.`
      : p === "untitled"
      ? "This matter has no title or summary of its own yet: call update_matter with a short plain title (no names, no salutation) and the 2-3 line summary, then answer."
      : p === "today"
      ? `Today is ${extra.today ?? "the date in the last system message"} (Europe/Zurich); your answer gives another day for today. Correct it, and count any days from today.`
      : p === "unresearched_law"
      ? "This matter is under Swiss or Liechtenstein law, and the person asks for the rules or your answer says which law applies, but no law was read this turn. Research with search_law or read_law (for a refund or billing dispute, start with OR Art. 1 ff., Art. 97 ff. and Art. 62 ff.) and cite each rule as [n]. If nothing can be read, say so and list the candidate rules, each marked \"unverified\"."
      : p === "uncited"
      ? "Your answer states what a party must or may do but cites none of the sources read this turn. End each such sentence with the [n] of the source it rests on, and mark anything you cannot source as unverified."
      : p === "tone"
      ? extra.tone || "The letter in your answer is not accepted: rewrite it polite and factual, close with thanks and an offer of a call, and leave out further steps, rights, regulators, consumer protection, dispute teams and escalation."
      : p === "undrafted"
      ? "The person asked for a letter or email and you did not write it. Call draft_document now, from the facts already in the documents and the conversation. Put [square-bracket placeholders] such as [your name] or [your address] where a fact is missing; never invent one and never ask for details first. Then answer in a few lines, with at most ONE question."
      : p === "chips"
      ? `Your suggested replies are not in the person's language. Write the answer again with the quick_replies block in ${reader?.language ?? "the person's language"}, in the person's voice.`
      : p === "questions"
      ? "Your answer asks more than one question. Keep the draft, and ask at most ONE question: the one fact that would most improve the letter."
      : p === "language"
      ? `Your answer is not in the person's language. Write it again in ${reader?.language ?? "the language the person wrote in"}, keeping every fact, date and [n]; quote a letter or statute in its own language only where you quote it.`
      : p === "narrated"
      ? "Your answer describes tool calls instead of making them. Nothing you described has happened. Call the tools now (natively, or with the TOOL/ARGS lines), then answer."
      : p === "unrecorded"
        ? dates.length
          ? `A stated date ${dates.join(", ")} is not recorded as a deadline. Call record_deadline now for it, quoting the sentence it comes from, then answer.`
          : "Your answer gives a deadline, but none is recorded in the matter. Call record_deadline now for each deadline, quoting the text it comes from, then answer."
        : p === "unresearched"
          ? "Nothing was researched this turn, yet you drafted, recorded a deadline or told the person what a party must or may do. Research first: read_law or search_law for Swiss and Liechtenstein law; web_search and read_page for a vendor's or company's own terms or policy (for a foreign vendor, its official policy page counts). Cite what you read as [n], and say what you could not find. Then draft or answer again."
        : p === "unsupported"
          ? "Your answer gives operational or technical instructions without citing a source. Use web_search and read_page to find and read current, authoritative documentation for each instruction, cite the supporting source as [n], and remove or mark as unverified anything you cannot confirm. Do not invent console paths, audit history, export fields, or support capabilities."
        : "Your answer states rules of law, but this turn consulted no source. Read each one now: read_law for a Swiss federal, cantonal or Liechtenstein act (act and article), web_search and read_page for anything else. Cite each as [n], and drop or mark as unverified any rule you cannot source.",
  );
  return `${lines.join("\n")}\nDo not apologise or mention this message; just do it.`;
}

/**
 * An answer that still narrates after its one correction is stored without
 * the narration: TOOL/ARGS lines, notes of calls, fenced JSON naming a tool.
 * The last round offers no tools, so nothing parses them there; left in, they
 * read as work done. What remains may be empty, and the caller says so.
 */
export function withoutNarration(text: string, toolNames: readonly string[]): string {
  const names = new Set(toolNames);
  return stripToolCallLines(stripMarkup(text))
    .replace(/```[a-z]*\n([\s\S]*?)```/g, (block, body: string) =>
      [...body.matchAll(/"(\w+)"/g)].some((m) => names.has(m[1])) ? "" : block,
    )
    .replace(/^\s*\(called [\w, ]+\)\s*$/gm, "")
    .trim();
}
