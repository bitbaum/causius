import { webSearch } from "@bitbaum/ai-kit/web";

/**
 * Can the agent look anything up? Found on the live site (6 Dec 2026): the
 * search address in the environment pointed at a port nothing listened on, so
 * every web_search came back "could not look" and no matter about foreign law
 * ever got a source, with no sign anywhere. /api/health now says it:
 * one real one-word query, answered or not, remembered for a minute.
 */
export type SearchBackend = "ok" | "down";

const TTL_MS = 60_000;
let cached: { at: number; value: SearchBackend } | undefined;
let inFlight: Promise<SearchBackend> | undefined;

export async function searchBackend(
  options: { search?: typeof webSearch; now?: number } = {},
): Promise<SearchBackend> {
  const now = options.now ?? Date.now();
  if (cached && now - cached.at < TTL_MS) return cached.value;
  inFlight ??= (async (): Promise<SearchBackend> => {
    try {
      // "nothing" means a backend answered, with no results: that is not down.
      const found = await (options.search ?? webSearch)("Swiss Code of Obligations", { limit: 1 });
      return found.status === "could_not_look" ? "down" : "ok";
    } catch {
      return "down";
    }
  })().then((value) => {
    cached = { at: now, value };
    return value;
  }).finally(() => {
    inFlight = undefined;
  });
  return inFlight;
}

/** For tests. */
export function forgetSearchBackend(): void {
  cached = undefined;
  inFlight = undefined;
}
