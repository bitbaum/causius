/**
 * Law first, on the server (dogfood round 4, item 1).
 *
 * Live, 7 Dec: asked for "a fresh follow-up draft ... and cite the rules you
 * rely on" in a Zurich matter, a free model called web_search for seven rounds
 * and never once read the law; the answer check found "unresearched_law" in
 * the last round, too late to act on. In a Swiss or Liechtenstein matter where
 * the person asks for the rules, or asks for a letter, the server now reads
 * the law itself before the model's first round, with concept terms taken from
 * the matter (never the counterparty's name), and the model starts from the
 * provisions instead of from a search engine.
 */
import { ASKS_LAW } from "./answer-check";

/** Places whose law the law tools read. */
export const LAW_PLACES = /^(?:CH|LI)(?:-|$)/;

/** The person asks for a letter, a draft or a reply (en/de/fr/it). */
export const ASKS_DRAFT =
  /\b(?:draft|letter|reply|respond|response|write\s+(?:to|a|an|back)|follow[\s-]?up|Entwurf|Brief|Schreiben|Antwort|antworten|schreiben|lettre|réponse|répondre|rédige[rz]?|brouillon|bozza|lettera|risposta|rispondere|scrivere)\b/i;

export interface LawConcept {
  /** Concept words for search_law, as the law words them, in German. */
  terms: string[];
  /** Candidate provisions to read with read_law; Swiss federal only. */
  articles: { act: string; article: string }[];
}

/** Matter words mapped to legal concepts, in the order they are tried. */
const CONCEPTS: readonly { match: RegExp; concept: LawConcept }[] = [
  {
    match: /refund|overpa(?:id|yment)|over-?charg|billing|billed|charged?\b|invoice|subscription|r(?:ü|ue)ckerstatt|rechnung|abgebucht|belastet|rembours|factur|prélev|rimbors|fattur|addebit|debt|contract|vertrag|contrat|contratto/i,
    concept: {
      terms: ["ungerechtfertigte Bereicherung", "Rückerstattung", "Vertrag Nichterfüllung"],
      articles: [
        { act: "OR", article: "62" },
        { act: "OR", article: "63" },
        { act: "OR", article: "67" },
        { act: "OR", article: "97" },
        { act: "OR", article: "1" },
      ],
    },
  },
  {
    match: /tenan|landlord|rent\b|rental|lease|flat|apartment|\bmiet|vermiet|wohnung|loyer|bail\b|locat|bailleur|affitt|locazion|locator/i,
    concept: { terms: ["Miete", "Kündigung"], articles: [] },
  },
  {
    match: /employ|dismiss|job\b|salary|wage|arbeit|kündigung|lohn|stelle\b|licenci|emploi|salaire|lavoro|licenzi|stipend|salari/i,
    concept: { terms: ["Arbeitsvertrag", "Kündigung"], articles: [] },
  },
];

/** Plain area words in German, for a matter no concept above fits. */
const AREA_WORDS: Record<string, string> = {
  tax: "Steuer",
  debt: "Betreibung",
  insurance: "Versicherung",
  social: "Sozialversicherung",
  migration: "Aufenthalt",
  company: "Gesellschaft",
  association: "Verein",
  family: "Familie",
  inheritance: "Erbschaft",
  consumer: "Kaufvertrag",
  purchase: "Kaufvertrag",
  neighbour: "Nachbarrecht",
  neighbor: "Nachbarrecht",
};

/** The legal concept a matter is about, from its own words: area, workflow, title, summary. */
export function lawConcept(matter: { title?: string; area?: string; workflow?: string; summary?: string }): LawConcept {
  const words = [matter.area, matter.workflow, matter.title, matter.summary].filter(Boolean).join(" ");
  for (const { match, concept } of CONCEPTS) if (match.test(words)) return { terms: [...concept.terms], articles: [...concept.articles] };
  const area = `${matter.area ?? ""} ${matter.workflow ?? ""}`.toLowerCase();
  const terms = [...new Set(Object.entries(AREA_WORDS).filter(([w]) => area.includes(w)).map(([, de]) => de))];
  return { terms: terms.length ? terms : ["Vertrag", "Pflicht"], articles: [] };
}

/** The server reads the law before the model's first round. */
export function lawFirst(turn: { jurisdiction: string | null | undefined; message: string }): boolean {
  if (!turn.jurisdiction || !LAW_PLACES.test(turn.jurisdiction)) return false;
  return ASKS_LAW.test(turn.message) || ASKS_DRAFT.test(turn.message);
}

/**
 * Said under an answer in a law-first turn where no law could be read: the
 * candidate rules, never claimed as read. Swiss matters only: they are the
 * Swiss Code of Obligations.
 */
export const RULES_TO_CHECK: Record<"en" | "de" | "fr" | "it", string> = {
  en: "Rules to check (unverified): OR Art. 62 ff. (unjust enrichment), Art. 97 ff. (non-performance), Art. 1 ff. (formation of the contract).",
  de: "Zu prüfende Bestimmungen (nicht überprüft): OR Art. 62 ff. (ungerechtfertigte Bereicherung), Art. 97 ff. (Nichterfüllung), Art. 1 ff. (Abschluss des Vertrags).",
  fr: "Règles à vérifier (non vérifiées) : CO art. 62 ss (enrichissement illégitime), art. 97 ss (inexécution), art. 1 ss (conclusion du contrat).",
  it: "Norme da verificare (non verificate): CO art. 62 segg. (indebito arricchimento), art. 97 segg. (inadempimento), art. 1 segg. (conclusione del contratto).",
};

/** The mid-turn nudge (item 1 iii): a rules question with no law read by round two. */
export const RESEARCH_LAW_NOW =
  "Research the Swiss law now with search_law or read_law (concept, not vendor) before anything else.";

const SEARCH_HOSTS = /^(?:www\.)?(?:google|bing|duckduckgo|yahoo|search\.yahoo|startpage|ecosia|yandex|baidu|qwant)\.[a-z.]{2,8}$/i;

/**
 * A page that can stand behind a statement: not a homepage, not a search
 * engine's page, not a search results URL (live, 7 Dec: "https://www.google.de/"
 * was cited as [1]).
 */
export function isUsableSource(url: string): boolean {
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    return false;
  }
  if (!/^https?:$/.test(u.protocol)) return false;
  if (u.pathname === "" || u.pathname === "/") return false;
  if (SEARCH_HOSTS.test(u.hostname)) return false;
  if (/\/search\b/i.test(u.pathname) && (u.searchParams.has("q") || u.searchParams.has("query"))) return false;
  return true;
}
