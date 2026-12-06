import { readFile } from "node:fs/promises";
import path from "node:path";

/**
 * The roadmap, counted from ROADMAP.md itself. The file in this repository is
 * where the roadmap is written (fleet AGENTS.md: Loki ingests it); reading it
 * here means the page cannot show a progress figure the file does not support.
 * Progress is only ever ticked items over all items. A section with no items
 * has no progress, and says nothing rather than "0%".
 */
export interface RoadmapItem {
  text: string;
  done: boolean;
}

export interface RoadmapSection {
  /** The anchor from `{#id}`, or a slug of the title. */
  id: string;
  title: string;
  /** The `##` group it sits under: Now, Next, Later. */
  group: string;
  items: RoadmapItem[];
  done: number;
  total: number;
  /** Whole percent, or null when the section has no items. */
  percent: number | null;
}

export interface Roadmap {
  sections: RoadmapSection[];
  done: number;
  total: number;
  percent: number | null;
}

export function percentOf(done: number, total: number): number | null {
  return total > 0 ? Math.round((done / total) * 100) : null;
}

const slug = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

/** Markdown links keep their words; the `{#anchor}` tag and emphasis marks go. */
function plain(text: string): string {
  return text
    .replace(/\s*\{#[\w-]+\}\s*$/, "")
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/`([^`]*)`/g, "$1")
    .trim();
}

/** Pure, so it is testable on a fixture. Items outside a `###` section are ignored. */
export function parseRoadmap(markdown: string): Roadmap {
  const sections: RoadmapSection[] = [];
  let group = "";
  let current: RoadmapSection | null = null;

  for (const line of markdown.split(/\r?\n/)) {
    const g = /^##\s+(.+?)\s*$/.exec(line);
    if (g && !line.startsWith("###")) {
      group = plain(g[1]!);
      current = null;
      continue;
    }
    const h = /^###\s+(.+?)\s*$/.exec(line);
    if (h) {
      const raw = h[1]!;
      const anchor = /\{#([\w-]+)\}\s*$/.exec(raw)?.[1];
      const title = plain(raw);
      current = { id: anchor ?? slug(title), title, group, items: [], done: 0, total: 0, percent: null };
      sections.push(current);
      continue;
    }
    const item = /^[-*]\s+\[([ xX])\]\s+(.+?)\s*$/.exec(line);
    if (item && current) {
      current.items.push({ done: item[1] !== " ", text: plain(item[2]!) });
    }
  }

  for (const s of sections) {
    s.total = s.items.length;
    s.done = s.items.filter((i) => i.done).length;
    s.percent = percentOf(s.done, s.total);
  }
  const populated = sections.filter((s) => s.total > 0);
  const done = populated.reduce((n, s) => n + s.done, 0);
  const total = populated.reduce((n, s) => n + s.total, 0);
  return { sections: populated, done, total, percent: percentOf(done, total) };
}

/** Read from the repository root; null when the file cannot be read. */
export async function loadRoadmap(): Promise<Roadmap | null> {
  try {
    return parseRoadmap(await readFile(path.join(process.cwd(), "ROADMAP.md"), "utf8"));
  } catch {
    return null;
  }
}
