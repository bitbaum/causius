import { readFileSync } from "node:fs";
import { join } from "node:path";

/**
 * The commit this release was built from, for /api/health: the deploy writes
 * `public/.well-known/fleet-release.json` into each release and its "commit"
 * is cut to 12 characters. Read once and kept; a missing or unreadable file
 * means no commit is reported, never a failed health check.
 */
export const RELEASE_FILE = join("public", ".well-known", "fleet-release.json");

const cache = new Map<string, string | null>();

export function releaseCommit(file: string = join(process.cwd(), RELEASE_FILE)): string | null {
  if (cache.has(file)) return cache.get(file)!;
  let commit: string | null = null;
  try {
    const value = (JSON.parse(readFileSync(file, "utf8")) as { commit?: unknown }).commit;
    if (typeof value === "string" && /^[0-9a-f]{7,64}$/i.test(value.trim())) commit = value.trim().slice(0, 12).toLowerCase();
  } catch {
    commit = null;
  }
  cache.set(file, commit);
  return commit;
}

/** For tests. */
export function forgetReleaseCommit(): void {
  cache.clear();
}
