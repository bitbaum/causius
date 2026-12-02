import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { caseFromReply } from "@/lib/analyze";
import { daysUntil } from "@/lib/case";

/**
 * The deadline eval: how often does a reply carry the right deadline?
 *
 * Pure scoring, no network. A reply is the model's raw text (what
 * `caseFromReply` takes in the app), so a stored reply goes through exactly the
 * path a live one does: extractJson, then the case schema. A reply that does
 * not become a case is a miss, never a pass.
 */
export interface LetterCase {
  id: string;
  lang: string;
  /** The reference "today" the deadline is judged against. */
  today: string;
  /** ISO date a careful reader derives from the letter; null when it states none. */
  expected: string | null;
  kind: "absolute" | "relative" | "none";
  file: string;
  quote?: string;
}

export interface StoredReply {
  id: string;
  source?: string;
  reply: string;
}

export interface Scored {
  id: string;
  expected: string | null;
  actual: string | null;
  correct: boolean;
  /** Why it is a miss when it is not a plain wrong date. */
  problem?: "no_reply" | "unparseable";
}

/** Exact date match; no deadline expected and none given is a correct answer too. */
export function deadlineCorrect(expected: string | null, actual: string | null | undefined): boolean {
  return (expected ?? null) === (actual ?? null);
}

export function scoreReply(c: Pick<LetterCase, "id" | "expected">, stored: StoredReply | undefined): Scored {
  if (!stored) return { id: c.id, expected: c.expected, actual: null, correct: false, problem: "no_reply" };
  const parsed = caseFromReply(stored.reply);
  if (!parsed) return { id: c.id, expected: c.expected, actual: null, correct: false, problem: "unparseable" };
  const actual = parsed.deadline ?? null;
  return { id: c.id, expected: c.expected, actual, correct: deadlineCorrect(c.expected, actual) };
}

export function scoreAll(cases: LetterCase[], replies: Map<string, StoredReply>): Scored[] {
  return cases.map((c) => scoreReply(c, replies.get(c.id)));
}

export function summary(results: Scored[]): { correct: number; total: number; pct: number } {
  const correct = results.filter((r) => r.correct).length;
  const total = results.length;
  return { correct, total, pct: total ? Math.round((correct / total) * 100) : 0 };
}

export function report(cases: LetterCase[], results: Scored[]): string {
  const rows = results.map((r) => {
    const c = cases.find((x) => x.id === r.id)!;
    const left = c.expected ? ` (${daysUntil(c.expected, c.today)} d from ${c.today})` : "";
    const mark = r.correct ? "ok  " : "MISS";
    const got = r.problem ? `<${r.problem}>` : (r.actual ?? "none");
    return `${mark} ${r.id.padEnd(34)} expected ${(r.expected ?? "none").padEnd(10)} got ${got}${r.correct ? "" : left}`;
  });
  const s = summary(results);
  return [...rows, "", `deadline accuracy ${s.correct}/${s.total} (${s.pct}%)`].join("\n");
}

export function readCases(dir: string): { cases: LetterCase[]; pdfs: { file: string; layer: "text" | "none"; letter: string }[] } {
  const raw = JSON.parse(readFileSync(join(dir, "cases.json"), "utf8"));
  return { cases: raw.cases, pdfs: raw.pdfs ?? [] };
}

export function readLetter(dir: string, c: LetterCase): string {
  return readFileSync(join(dir, c.file), "utf8");
}

export function readReplies(dir: string): Map<string, StoredReply> {
  const out = new Map<string, StoredReply>();
  for (const f of readdirSync(dir).filter((n) => n.endsWith(".json"))) {
    const r = JSON.parse(readFileSync(join(dir, f), "utf8")) as StoredReply;
    out.set(r.id, r);
  }
  return out;
}

/** Where an optional private letter set lives unless told otherwise. */
export const DEFAULT_PRIVATE_DIR = "/opt/causius/shared/eval-private";

/**
 * An optional private set, same layout as the public one (`cases.json` with
 * letter files, `replies/*.json` for stored replies), scored separately.
 *
 * Nothing about its content is ever returned: only counts, the score, and
 * pass/fail by position. No ids, filenames, quotes or dates leave this
 * function, so nothing here can reach a terminal, a log or a CI artefact.
 */
export function scorePrivate(dir: string): { lines: string[]; scored?: { correct: number; total: number; pct: number } } {
  if (!existsSync(dir)) return { lines: ["private set: not present, skipped"] };
  let cases: LetterCase[];
  let replies = new Map<string, StoredReply>();
  try {
    cases = readCases(dir).cases ?? [];
    const repliesDir = join(dir, "replies");
    if (existsSync(repliesDir)) replies = readReplies(repliesDir);
  } catch {
    return { lines: ["private set: present but unreadable, skipped"] };
  }
  if (cases.length === 0) return { lines: ["private set: no letters, skipped"] };
  if (replies.size === 0) return { lines: [`private set: ${cases.length} letters, no stored replies, skipped`] };
  const results = scoreAll(cases, replies);
  const s = summary(results);
  const rows = results.map((r, i) => `${r.correct ? "ok  " : "MISS"} private #${i + 1}`);
  return { lines: [...rows, "", `private: ${s.correct}/${s.total} (${s.pct}%)`], scored: s };
}
