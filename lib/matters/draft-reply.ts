import en from "../../messages/en.json";
import de from "../../messages/de.json";
import fr from "../../messages/fr.json";
import it from "../../messages/it.json";
import type { Locale } from "../../i18n/routing";

/**
 * The one obvious next step after an analysis is the draft (round 5, item 1).
 * The button is the server's, not the model's: a model that forgets it, or
 * writes it in another language, would leave the person with no way to the
 * letter. Each label also matches DRAFT_ASK, so tapping it sends the request
 * the agent answers with a draft.
 */
export const DRAFT_REPLY_LABEL: Record<Locale, string> = {
  en: en.Matter.draftReplyAction,
  de: de.Matter.draftReplyAction,
  fr: fr.Matter.draftReplyAction,
  it: it.Matter.draftReplyAction,
};

const MAX_REPLIES = 4;

/** The suggested replies with the draft button first, once; unchanged when no draft is on offer. */
export function withDraftReply(replies: readonly string[], opts: { locale: Locale; offer: boolean }): string[] {
  if (!opts.offer) return [...replies];
  const label = DRAFT_REPLY_LABEL[opts.locale];
  const others = replies.filter((r) => !isDraftReply(r));
  return [label, ...others].slice(0, MAX_REPLIES);
}

export function isDraftReply(text: string): boolean {
  return Object.values(DRAFT_REPLY_LABEL).some((label) => label.toLowerCase() === text.trim().toLowerCase());
}
