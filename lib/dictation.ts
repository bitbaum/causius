import type { ByokConfig } from "@bitbaum/ai-kit/byok";
import { API } from "./routes";

/** What the server answers when a take is neither paid for nor on the person's own key. */
export const DICTATION_GATE = "subscribe_or_own_key";

/** The one vendor on ai-kit's own-key list that its speech chain speaks to. */
export const SPEECH_VENDOR = "groq";

/** The person's own key when it can transcribe. A key for another vendor never leaves the browser for this. */
export function speechKey(own: ByokConfig | null): ByokConfig | null {
  return own?.vendor === SPEECH_VENDOR ? own : null;
}

/** A take the server failed on. chatkit picks its message from `status` and keeps the take for a retry. */
export class TakeFailed extends Error {
  constructor(readonly status: number) {
    super(`transcription failed (${status})`);
  }
}

/**
 * Send one take to /api/transcribe, with the person's own key when it can
 * transcribe. Null means the server asks for a subscription or an own key.
 */
export async function sendTake(audio: Blob, locale: string, own: ByokConfig | null): Promise<string | null> {
  const form = new FormData();
  form.append("audio", audio, "dictation.webm");
  form.append("locale", locale);
  const key = speechKey(own);
  if (key) form.append("byok", JSON.stringify(key));
  const response = await fetch(API.transcribe, { method: "POST", body: form });
  if (response.status === 402) return null;
  if (!response.ok) throw new TakeFailed(response.status);
  const said = (await response.json()) as { text?: unknown };
  return typeof said.text === "string" ? said.text.trim() : "";
}
