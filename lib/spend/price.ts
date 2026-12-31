/**
 * The most one spoken take can cost us, from its size, in millionths of a franc.
 *
 * Groq's list price, read on 2026-12-31 at
 * https://console.groq.com/docs/speech-to-text: USD 0.111 an hour for the
 * dearer of the two models the chain tries, at least 10 seconds a request.
 *
 * The vendor bills seconds and the server sees bytes, so this assumes 8 kbit/s,
 * far below what a browser records speech at: the seconds, and so the cost, can
 * only be too high. A dollar is counted as a franc.
 */
const USD_PER_HOUR = 0.111;
const MIN_SECONDS = 10;
const BYTES_PER_SECOND = 1_000;

export function takeCostMicro(bytes: number): number {
  const seconds = Math.max(MIN_SECONDS, bytes / BYTES_PER_SECOND);
  return Math.ceil((seconds / 3600) * USD_PER_HOUR * 1_000_000);
}
