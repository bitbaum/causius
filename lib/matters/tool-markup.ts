/**
 * Tool calls a model wrote as markup instead of making them.
 *
 * Live, 7 Dec 2026 (QA matter A): after a minute of work the stored answer was
 *
 *   [tool search_law] <parameter=terms> ["Mietvertrag", …] </parameter> … </tool_call>
 *
 * a Hermes/Qwen-style call written as text, imitating the loop's own result
 * wrapper. Nothing caught it, the Copy button copied it, and no draft was made.
 * Here the three shapes models write are read as calls (so a round with tools
 * runs them like native ones), recognised (so a final answer holding them is
 * "narrated"), and stripped (so none of it is ever stored or shown).
 */

export interface MarkupCall {
  name: string;
  /** Arguments as a JSON object string, as the loop's native calls carry them. */
  args: string;
}

const PARAM = /<parameter=([\w-]+)>\s*([\s\S]*?)\s*<\/parameter>/g;
const HERMES = /<tool_call>\s*(\{[\s\S]*?\})\s*<\/tool_call>/g;
const FUNCTION = /<function=([\w-]+)>([\s\S]*?)(?:<\/function>|(?=<function=)|$)/g;
const BRACKET = /\[tool ([\w-]+)\]((?:\s*<parameter=[\w-]+>[\s\S]*?<\/parameter>)*)/g;
const ANY = /<\/?tool_calls?>|<function=[\w-]+>|<\/function>|<parameter=[\w-]+>|<\/parameter>|^\s*\[tool [\w-]+\]/m;

function value(raw: string): unknown {
  const text = raw.trim();
  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
}

function params(body: string): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [, key, raw] of body.matchAll(PARAM)) out[key!] = value(raw!);
  return out;
}

/** The calls written as markup, for tools in `names` only; in the order written. */
export function parseMarkupCalls(text: string, names: readonly string[]): MarkupCall[] {
  const known = new Set(names);
  const found: Array<MarkupCall & { at: number }> = [];
  for (const m of text.matchAll(HERMES)) {
    try {
      const json = JSON.parse(m[1]!) as { name?: unknown; arguments?: unknown; parameters?: unknown };
      const args = json.arguments ?? json.parameters ?? {};
      if (typeof json.name === "string" && known.has(json.name))
        found.push({ name: json.name, args: typeof args === "string" ? args : JSON.stringify(args), at: m.index! });
    } catch {
      // Not JSON: not a call.
    }
  }
  for (const m of text.matchAll(FUNCTION))
    if (known.has(m[1]!)) found.push({ name: m[1]!, args: JSON.stringify(params(m[2]!)), at: m.index! });
  for (const m of text.matchAll(BRACKET))
    if (known.has(m[1]!)) found.push({ name: m[1]!, args: JSON.stringify(params(m[2]!)), at: m.index! });
  return found.sort((a, b) => a.at - b.at).map(({ name, args }) => ({ name, args }));
}

/** True when the text holds any tool-call markup, known tool or not. */
export function hasMarkup(text: string): boolean {
  return ANY.test(text);
}

/** The text without any tool-call markup; what is left may be empty. */
export function stripMarkup(text: string): string {
  if (!hasMarkup(text)) return text;
  return text
    .replace(HERMES, "")
    .replace(/<tool_calls?>[\s\S]*?<\/tool_calls?>/g, "")
    .replace(/<function=[\w-]+>[\s\S]*?(?:<\/function>|$)/g, "")
    .replace(/\[tool [\w-]+\](?:\s*<parameter=[\w-]+>[\s\S]*?<\/parameter>)*/g, "")
    .replace(/<parameter=[\w-]+>[\s\S]*?<\/parameter>/g, "")
    .replace(/<\/?tool_calls?>|<function=[\w-]+>|<\/function>|<\/?parameter(?:=[\w-]+)?>/g, "")
    .replace(/^\s*\[tool [\w-]+\].*$/gm, "")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}
