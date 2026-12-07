/**
 * The conversation as the model is shown it.
 *
 * Live, 7 Dec 2026 (DCE-8, FAIL b): a new draft copied the escalating sentence
 * of an old one, word for word. The last 30 messages went to the model as
 * stored, including earlier answers that held the old letter, and every
 * document went with them, old drafts included. The model copies what it
 * sees. So, for the model only (nothing stored changes):
 *
 * - a letter inside an earlier assistant answer is replaced by a pointer to
 *   the current draft in Documents;
 * - in a draft shown as context, every sentence the tone check flags is
 *   replaced, so it cannot be copied.
 */
import { weekdayOf, zurichToday } from "../dates";
import { replaceLetters } from "./letters";
import type { MessageEvent } from "./store";
import { toneProblems } from "./tone";

export { letterBlocks } from "./letters";

export function omittedDraft(currentDraftId?: string): string {
  return currentDraftId
    ? `[earlier draft omitted; the current version is document ${currentDraftId} in Documents]`
    : "[earlier draft omitted; the current version is in Documents]";
}

/** "[written Monday 2026-12-07]": the Zurich day a message was written, so "today" in it is read as that day (item 3). */
export function writtenOn(at: string): string {
  const time = new Date(at);
  if (Number.isNaN(time.getTime())) return "";
  const day = zurichToday(time);
  return `[written ${weekdayOf(day, "en", "long")} ${day}] `;
}

/**
 * History messages as the model sees them, never stored: each with the day it
 * was written, the person's words as written, earlier letters left out.
 */
export function forModel(
  history: readonly MessageEvent[],
  drafts: { currentDraftId?: string } = {},
): { role: "user" | "assistant"; content: string }[] {
  return history.map((e) => ({
    role: e.role,
    content: writtenOn(e.at) + (e.role === "assistant" ? replaceLetters(e.text, () => omittedDraft(drafts.currentDraftId)) : e.text),
  }));
}

/** A draft as context: each sentence the tone check flags is replaced, so it cannot be copied. */
export function toneFiltered(text: string, own: readonly string[] = []): string {
  return text.replace(/[^.!?\n]+[.!?]*/g, (sentence) =>
    sentence.trim() && toneProblems(sentence, { own, to: "company", hints: true }).length ? `${/^\s*/.exec(sentence)![0]}[sentence removed: tone]` : sentence,
  );
}

/** `text` with every sentence the tone check flags dropped from its letters: the last resort after the corrections. */
export function withoutToneSentences(text: string, own: readonly string[] = []): string {
  return replaceLetters(text, (b) => {
    const whole = text.slice(b.start, b.end);
    return whole.replace(/[^.!?\n]+[.!?]*/g, (sentence) =>
      sentence.trim() && toneProblems(sentence.replace(/^[\s>]+/, ""), { own, to: "company", hints: true }).length ? "" : sentence,
    );
  });
}
