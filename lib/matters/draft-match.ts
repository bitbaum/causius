/**
 * Two draft_document calls in one reply, stored 1.2 s apart under different
 * titles for the same case (live, 6 Dec), are one letter written twice. A new
 * draft is an UPDATE of an earlier one when it has the same purpose: titles
 * that mostly overlap, bodies that mostly overlap, or the same reference
 * number. A different addressee is a different letter: a different `to`, or
 * (round 3) a different first address line.
 */
import { isSalutation } from "./letters";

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

/** The first line when it names who the letter goes to ("Google Cloud Billing Support"); null for a salutation. */
function addressee(body: string): string | null {
  const lines = body.split("\n").map((l) => l.trim()).filter(Boolean);
  const first = lines[0];
  // An address line stands above the letter: more lines follow, and it is a name, not a sentence.
  if (!first || lines.length < 3 || first.length < 3 || first.length > 80 || /[.!?:]$/.test(first) || isSalutation(first)) return null;
  return first.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
}

const subject = (body: string) => /^\s*(?:Re|Subject|Betreff|Objet|Oggetto)\s*:\s*(.+)$/im.exec(body)?.[1]?.trim().toLowerCase() ?? null;

/** A missing `to` (a draft from before it existed) matches any. */
export function samePurpose(next: DraftLike, earlier: DraftLike): boolean {
  if (next.to && earlier.to && next.to !== earlier.to) return false;
  const a = addressee(next.body);
  const b = addressee(earlier.body);
  if (a && b && a !== b) return false;
  // The same addressee and the same subject line: the same letter, reworded.
  if (a && a === b && subject(next.body) && subject(next.body) === subject(earlier.body)) return true;
  if (overlap(tokens(next.title), tokens(earlier.title)) >= 0.6) return true;
  if (jaccard(tokens(next.body), tokens(earlier.body)) >= 0.45) return true;
  const refsNext = referencesIn(`${next.title}\n${next.body}`);
  const refsEarlier = referencesIn(`${earlier.title}\n${earlier.body}`);
  return [...refsNext].some((r) => refsEarlier.has(r));
}

/**
 * Which drafts an existing matter already holds twice (live, 7 Dec): each
 * older draft with the same purpose as a newer current one is superseded by
 * the newest such. Computed when read, never written: idempotent.
 */
export function supersededDrafts(drafts: readonly (DraftLike & { id: string; createdAt: string })[]): Map<string, string> {
  const newestFirst = [...drafts].sort((x, y) => y.createdAt.localeCompare(x.createdAt));
  const current: typeof newestFirst = [];
  const by = new Map<string, string>();
  for (const d of newestFirst) {
    const newer = current.find((c) => samePurpose(c, d));
    if (newer) by.set(d.id, newer.id);
    else current.push(d);
  }
  return by;
}
