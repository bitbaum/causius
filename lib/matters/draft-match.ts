/**
 * Two draft_document calls in one reply, stored 1.2 s apart under different
 * titles for the same case (live, 6 Dec), are one letter written twice. A new
 * draft is an UPDATE of an earlier one when it has the same purpose: titles
 * that mostly overlap, bodies that mostly overlap, or the same reference
 * number. A different addressee is a different letter.
 */

const STOP = new Set(["the", "a", "an", "of", "to", "for", "and", "in", "on", "der", "die", "das", "und", "an", "le", "la", "les", "de", "du", "des", "et", "il", "lo", "i", "di", "per", "e"]);

const tokens = (s: string): Set<string> =>
  new Set((s.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []).filter((w) => w.length > 1 && !STOP.has(w)));

function referencesIn(s: string): Set<string> {
  const out = new Set<string>();
  for (const m of s.matchAll(/#\s?(\d{3,})|\b(\d{6,})\b/g)) out.add(m[1] ?? m[2]!);
  return out;
}

const overlap = (a: Set<string>, b: Set<string>): number => {
  if (!a.size || !b.size) return 0;
  let shared = 0;
  for (const w of a) if (b.has(w)) shared++;
  return shared / Math.min(a.size, b.size);
};
const jaccard = (a: Set<string>, b: Set<string>): number => {
  if (!a.size || !b.size) return 0;
  let shared = 0;
  for (const w of a) if (b.has(w)) shared++;
  return shared / (a.size + b.size - shared);
};

export interface DraftLike {
  title: string;
  body: string;
  to?: string;
}

export function samePurpose(next: DraftLike, earlier: DraftLike): boolean {
  if (next.to && earlier.to && next.to !== earlier.to) return false;
  if (overlap(tokens(next.title), tokens(earlier.title)) >= 0.6) return true;
  if (jaccard(tokens(next.body), tokens(earlier.body)) >= 0.45) return true;
  const a = referencesIn(`${next.title}\n${next.body}`);
  const b = referencesIn(`${earlier.title}\n${earlier.body}`);
  return [...a].some((r) => b.has(r));
}
