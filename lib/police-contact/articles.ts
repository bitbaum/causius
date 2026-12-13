/** Every article the content cites is one of the StPO, read in Solon. */
const STPO = "https://solon.orangecat.ch/law/46d2d1e8-76b6-4f17-a9e6-c4a8a119e646";

export const lawUrl = (article: number): string => `${STPO}?at=art_${article}`;

const ONE = String.raw`\d+(?:\s+Abs\.\s+\d+(?:–\d+)?(?:\s+(?:and|und)\s+\d+(?![\d\s]*(?:Abs|lit)))?)?(?:\s+lit\.\s+[a-z](?![a-z]))?`;
/** "Art. 215 Abs. 2, 113 Abs. 1": one "Art." and the list that follows it. */
const LIST = new RegExp(String.raw`Art\.\s+${ONE}(?:,\s*${ONE}(?![\d.]*\s*(?:Abs\.\s*\d+\s*)?(?:days|Tage|Monate|months)))*`, "g");
const ENTRY = new RegExp(String.raw`(?:Art\.\s+)?(${ONE})`, "g");

export interface Part {
  text: string;
  article?: number;
}

/** A text as plain runs and article references; joined, it is the text again. */
export function splitArticles(text: string): Part[] {
  const parts: Part[] = [];
  let at = 0;
  for (const list of text.matchAll(LIST)) {
    for (const entry of list[0].matchAll(ENTRY)) {
      const start = list.index + entry.index;
      if (start > at) parts.push({ text: text.slice(at, start) });
      parts.push({ text: entry[0], article: Number.parseInt(entry[1]!, 10) });
      at = start + entry[0].length;
    }
  }
  if (at < text.length) parts.push({ text: text.slice(at) });
  return parts;
}

export const articlesIn = (text: string): number[] => splitArticles(text).flatMap((p) => (p.article ? [p.article] : []));
