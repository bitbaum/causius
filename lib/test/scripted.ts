/**
 * A scripted model for agent tests: no network, no paid call. Each request
 * gets the next reply; the last one repeats. `seen` holds every request body,
 * so a test can read exactly what the model was sent.
 */
export type ScriptedReply = { text?: string; tools?: Array<[string, unknown]> };

export function scriptedModel(replies: ScriptedReply[]) {
  const seen: string[] = [];
  let n = 0;
  const impl: typeof fetch = async (_url, init) => {
    seen.push(String(init?.body ?? ""));
    const r = replies[Math.min(n++, replies.length - 1)]!;
    return Response.json({
      choices: [
        {
          message: {
            role: "assistant",
            content: r.text ?? "",
            tool_calls: r.tools?.map(([name, args], i) => ({ id: `c${n}_${i}`, type: "function", function: { name, arguments: JSON.stringify(args) } })),
          },
          finish_reason: r.tools ? "tool_calls" : "stop",
        },
      ],
    });
  };
  /** The messages of request `i` (default: the last one). */
  const messages = (i = seen.length - 1) =>
    (JSON.parse(seen[i]!) as { messages: Array<{ role: string; content: string }> }).messages;
  return { impl, seen, messages };
}

/** A Solon search that always finds one provision. */
export const solonHit = async () => [
  {
    actId: "or",
    authority: "ch",
    title: "Obligationenrecht",
    systematicNumber: "220",
    path: "art_271",
    heading: "Art. 271 Anfechtbarkeit der Kündigung",
    text: "Die Kündigung ist anfechtbar, wenn sie gegen den Grundsatz von Treu und Glauben verstösst.",
    dateBasis: "in_force",
    inForceFrom: "2026-01-01",
    sourceUrl: null,
    contentSha256: "a".repeat(64),
  },
];
