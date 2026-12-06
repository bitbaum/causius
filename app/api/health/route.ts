import { freeAvailability } from "@/lib/analyze";
import { searchBackend } from "@/lib/search-health";

/**
 * GET /api/health — is the site up, can it analyse a letter without the
 * reader's own key, and can the agent look things up? Booleans and one word
 * only: which vendors are keyed is nobody's business, and no key or key hint is
 * ever returned.
 *
 * `search_backend` is "ok" or "down", from a real one-word query remembered for
 * a minute (lib/search-health.ts): a dead search address cannot rot silently.
 *
 * The intake page reads this to say what will happen before a letter is typed
 * in, and it is the one thing to curl after a deploy.
 */
export const dynamic = "force-dynamic";

export async function GET() {
  return Response.json(
    { ok: true, analysis: freeAvailability(process.env), search_backend: await searchBackend() },
    { headers: { "Cache-Control": "no-store" } },
  );
}
