import type { Locale } from "../../i18n/routing";

/**
 * The one obvious next step after an analysis is the draft (round 5, item 1).
 * The button is the server's, not the model's: a model that forgets it, or
 * writes it in another language, would leave the person with no way to the
 * letter. Each label also matches DRAFT_ASK, so tapping it sends the request
 * the agent answers with a draft.
 */
export const DRAFT_REPLY_LABEL: Record<Locale, string> = {
  en: "Draft reply",
  de: "Antwort entwerfen",
  fr: "Rédiger une réponse",
  it: "Preparare una risposta",
};

const MAX_REPLIES = 4;

/** The suggested replies with the draft button first, once; unchanged when no draft is on offer. */
export function withDraftReply(replies: readonly string[], opts: { locale: Locale; offer: boolean }): string[] {
  if (!opts.offer) return [...replies];
  const label = DRAFT_REPLY_LABEL[opts.locale];
  const others = replies.filter((r) => !Object.values(DRAFT_REPLY_LABEL).some((l) => l.toLowerCase() === r.trim().toLowerCase()));
  return [label, ...others].slice(0, MAX_REPLIES);
}
