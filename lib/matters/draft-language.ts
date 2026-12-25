import { locales, type Locale } from "@/i18n/routing";
import { answerLanguage } from "./answer-check";

/** The first words of a letter, for one too short to tell by its running text. */
const OPENS: Record<Locale, RegExp> = {
  en: /^[ \t>*_]*(?:Dear\b|Hello\b|To whom it may concern)/im,
  de: /^[ \t>*_]*(?:Sehr geehrte|Guten Tag\b|Liebe[rs]?\s)/im,
  fr: /^[ \t>*_]*(?:Madame|Monsieur|Mesdames|Bonjour\b)/im,
  it: /^[ \t>*_]*(?:Gentil[ei]\b|Egregi[oa]\b|Spettabile\b|Buongiorno\b)/im,
};

/** The language a stored draft is written in, or null when it cannot be told. */
export function draftLanguage(text: string): Locale | null {
  const found = answerLanguage(text);
  return locales.find((l) => l === found) ?? locales.find((l) => OPENS[l].test(text)) ?? null;
}

const NAMED: Record<string, Locale> = { English: "en", German: "de", French: "fr", Italian: "it" };

/** The language the "Rewrite in …" button asked for (DraftView's rewriteMessage), or null. */
export function rewriteTarget(message: string): Locale | null {
  return NAMED[/^Please rewrite the draft '[\s\S]+' in (English|German|French|Italian)\s*$/.exec(message)?.[1] ?? ""] ?? null;
}
