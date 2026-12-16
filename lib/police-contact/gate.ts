import { notFound } from "next/navigation";
import type { PoliceLocale } from "./content";
import { policeContactEnabled } from "./flag";

export const isPoliceLocale = (locale: string): locale is PoliceLocale => locale === "de" || locale === "en";

/** The page's language, or a 404: flag off, or a language not translated yet. */
export function policeLocale(locale: string): PoliceLocale {
  if (!policeContactEnabled() || !isPoliceLocale(locale)) notFound();
  return locale;
}

/** Neither page is for search engines. */
export const NO_INDEX = { index: false, follow: false } as const;
