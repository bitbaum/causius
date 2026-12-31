import {
  ChainExhaustedError,
  createHealthTracker,
  looksLikeSilence,
  speechChain,
  speechConfigured,
  transcribe,
} from "@bitbaum/ai-kit";
import { isByokConfig, type ByokConfig } from "@bitbaum/ai-kit/byok";
import { DICTATION_GATE, speechKey } from "@/lib/dictation";
import { callerKey, limits, tooMany } from "@/lib/limits";
import { json } from "@/lib/matters/http";
import { auth } from "@/lib/auth";
import { dbConfigured, getDb } from "@/lib/db";
import { release, reserve } from "@/lib/spend/ledger";
import { takeCostMicro } from "@/lib/spend/price";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** A take is capped at two minutes in the browser; this is the server's own ceiling. */
const MAX_BYTES = 8 * 1024 * 1024;
const health = createHealthTracker();

/** The caller's own key from the form, or null when there is none that can transcribe. */
function ownKey(form: FormData): ByokConfig | null {
  const raw = form.get("byok");
  if (typeof raw !== "string") return null;
  try {
    const config: unknown = JSON.parse(raw);
    return isByokConfig(config) ? speechKey(config) : null;
  } catch {
    return null;
  }
}

/**
 * POST /api/transcribe — the server leg of the microphone.
 *
 * The money rule: a take runs on the caller's own Groq key, or on ours when
 * the caller's payments leave room for its cost (lib/spend/ledger.ts), which is
 * taken before the vendor is called. Everyone else gets 402, whatever the
 * vendor charges us today; the browser's own recognition is the free path. An
 * own key that fails is never retried on ours. The key is used for this one
 * call, never stored or logged.
 *
 * Speaking is the one place a letter's content leaves the browser WITHOUT
 * passing through lib/redact.ts: audio cannot be anonymised. It goes to the
 * speech vendor and nowhere else, it is not stored, and nothing about it is
 * logged but which vendor answered. The page says so before the first take
 * (see /security). The transcript comes back as text the person can edit
 * before it is sent, and sending it runs the usual redaction.
 */
export async function POST(request: Request) {
  const session = await auth();
  const allowed = limits.transcribe.check(callerKey(request, `transcribe:${session?.actorId ?? "anon"}`));
  if (!allowed.allowed) return tooMany(allowed);
  // Refused before the body is read; the form's other fields are small.
  if (Number(request.headers.get("content-length")) > MAX_BYTES + 64 * 1024) {
    return json({ error: "too_large" }, 413);
  }

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return json({ error: "bad_request" }, 400);
  }
  const own = ownKey(form);
  if (!own && !session) return json({ error: DICTATION_GATE }, 402);
  const audio = form.get("audio");
  if (!(audio instanceof Blob) || audio.size === 0) return json({ error: "bad_request" }, 400);
  if (audio.size > MAX_BYTES) return json({ error: "too_large" }, 413);

  let reservation: string | null = null;
  if (!own) {
    reservation = session && dbConfigured() ? await reserve(getDb(), session.actorId, "transcribe", takeCostMicro(audio.size)) : null;
    if (!reservation) return json({ error: DICTATION_GATE }, 402);
    if (!speechConfigured(process.env)) {
      await release(getDb(), reservation);
      return json({ error: "not_configured" }, 503);
    }
  }

  const chain = speechChain();
  try {
    const result = await transcribe({
      audio,
      filename: "dictation.webm",
      language: String(form.get("locale") ?? "") || undefined,
      chain,
      env: own ? Object.fromEntries(chain.map((link) => [link.provider.keyEnv, own.apiKey])) : process.env,
      // One person's bad key must not mark the vendor down for the others.
      health: own ? undefined : health,
      timeoutMs: 20_000,
      signal: request.signal,
    });
    console.info(`[transcribe] served by ${result.id}${own ? " (own key)" : ""}`);
    const said = result.text.trim();
    return json({ text: looksLikeSilence(said) ? "" : said });
  } catch (error) {
    if (error instanceof ChainExhaustedError) {
      if (reservation) await release(getDb(), reservation);
      return json({ error: "busy" }, 503);
    }
    throw error;
  }
}
