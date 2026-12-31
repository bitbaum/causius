import type { ChatMessageData, Thinking } from "@bitbaum/chatkit/react";
import type { MatterEvent, MatterView, MessageEvent, StepEvent } from "@/lib/matters/store";
import { withDocumentNames } from "@/lib/matters/doc-names";
import { takeReplies } from "@/lib/matters/suggestions";
import { stripMarkup } from "@/lib/matters/tool-markup";
import { unfence } from "@/lib/matters/unfence";

/** The translator toChat needs: next-intl's, or a stub in tests. */
type T = (key: string, values?: Record<string, string | number>) => string;

/**
 * What an old stored answer shows: never tool-call markup (live, 7 Dec), and a
 * letter fenced before unfence ran at store time shows as wrapped, quoted prose.
 */
export function shownText(text: string): string {
  return unfence(stripMarkup(text));
}

const TOOL_KEYS = new Set([
  "read_law",
  "search_law",
  "search_failed",
  "from_case",
  "review",
  "unverified",
  "web_search",
  "read_page",
  "record_deadline",
  "add_task",
  "note_fact",
  "update_matter",
  "draft_document",
  "request_approval",
  "error",
]);

/**
 * Messages for chatkit, with the sources an answer cited and, above an answer,
 * what the agent did on the way to it — the step events since the last
 * message, as chatkit's "Thought for …" row. Once a helper works on the
 * matter, a message from someone other than the reader carries the name they
 * go by here: the owner is "Client", a helper their public name.
 */
export function toChat(events: MatterEvent[], t: T, m: MatterView, me: string): ChatMessageData[] {
  const alias = new Map(m.participants.map((p) => [p.sub, p.alias]));
  const shared = m.participants.length > 1;
  const agentName = t("agentName");
  // Internal ids and raw suggestions are taken out where an answer is stored; this catches what was stored before.
  const own = events.flatMap((e) => (e.kind === "message" && e.role === "user" ? [e.text] : []));
  const named = (text: string) => withDocumentNames(text, m.documents ?? [], own);
  let steps: StepEvent[] = [];
  return events.flatMap((e): ChatMessageData[] => {
    if (e.kind === "step") {
      steps.push(e);
      return [];
    }
    let thinking = e.role === "assistant" && steps.length ? thoughtFrom(steps, e, t) : undefined;
    // What was read but not cited sits in the same collapsed row, under the answer.
    if (e.role === "assistant" && e.consulted?.length) {
      const read = e.consulted.map((s) => ({ label: t("consulted"), detail: `${s.title} — ${s.url}` }));
      thinking = { ...thinking, steps: [...(thinking?.steps ?? []), ...read] };
    }
    steps = [];
    const citations = e.sources?.length
      ? Object.fromEntries(e.sources.map((s) => [s.id, { label: s.title, detail: s.url }]))
      : undefined;
    const shown = e.role === "assistant" ? takeReplies(named(shownText(e.text))) : { text: shownText(e.text), replies: [] };
    const replies = e.replies?.length ? e.replies.map(named) : shown.replies;
    return [
      {
        id: String(e.id),
        role: e.role,
        content: e.sources?.length
          ? `${shown.text}\n\n${e.sources.map((s) => `[${s.id}] [${s.title}](${s.url})`).join("  \n")}`
          : shown.text,
        citations,
        replies: replies.length ? replies : undefined,
        thinking,
        speaker:
          e.role === "assistant"
            ? { name: agentName }
            : (shared || e.actorAlias) && e.actor !== me && e.actor !== "me"
              ? { name: e.actorAlias ? t("roomMemberAlias", { alias: e.actorAlias }) : (alias.get(e.actor) ?? "") }
              : undefined,
      },
    ];
  });
}

/**
 * The agent's steps as chatkit's thinking row: the tool's name as the label,
 * its one-line summary as the detail, and how long the turn took — from the
 * first step to the answer — when the stored times allow it.
 */
function thoughtFrom(steps: StepEvent[], answer: MessageEvent, t: T): Thinking {
  const from = Date.parse(steps[0].at);
  const to = Date.parse(answer.at);
  const durationMs = Number.isFinite(from) && Number.isFinite(to) && to >= from ? to - from : undefined;
  return {
    durationMs,
    steps: steps.map((s) => ({ label: t(`tool.${TOOL_KEYS.has(s.tool) ? s.tool : "other"}`), detail: s.summary })),
  };
}
