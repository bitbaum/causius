/**
 * A draft is the person's name on a page. A legal citation in it is accepted
 * only when the provision was read this turn (read_law, search_law); one the
 * model wrote from memory is refused and the model is told to read it or drop it.
 */

/** What a read_law / search_law call brought back, reduced to what a citation can be checked against. */
export interface ProvisionRead {
  /** The act as asked for or found: an abbreviation or an SR number. May be empty. */
  act: string;
  /** The article or paragraph number. May be empty when only text is known. */
  provision: string;
  /** The text or heading returned: any "Art. N" in it counts as read. */
  text: string;
}

export function provisionsRead(read: ProvisionRead): ProvisionRead {
  return { act: read.act.trim().toUpperCase(), provision: read.provision.trim().toUpperCase(), text: read.text };
}

const ACTS = "OR|ZGB|StGB|SchKG|ZPO|DBG|StHG|AIG|ATSG|CO|CC|CPC|LP|PGR|ABGB|StG|VStrR|BV|Cst|BGG";
const ARTICLE = new RegExp(
  `\\b[Aa]rt(?:ikel|icle|icolo|ículo|\\.)\\s*(\\d+[a-z]{0,6})(?:\\s*(?:Abs\\.?|al\\.|cpv\\.?|para\\.?)\\s*\\d+)?(?:\\s*(?:lit\\.|let\\.)\\s*[a-z])?(?:\\s+(${ACTS})\\b)?`,
  "g",
);
const PARAGRAPH = new RegExp(`§\\s*(\\d+[a-z]{0,6})(?:\\s+(${ACTS})\\b)?`, "g");
const ACT_FIRST = new RegExp(`\\b(${ACTS})\\s+(?:Art\\.?\\s*)?(\\d+[a-z]{0,6})\\b`, "g");
const SR = /\bSR\s*(\d{3}(?:\.\d+)*)/g;
const LGBL = /\bLGBl\.?\s*(\d[\d./ ]*\d)/g;

interface Cite {
  shown: string;
  act: string;
  provision: string;
  /** "SR 220": a collection number, not an article. */
  collection?: string;
}

function citesIn(text: string): Cite[] {
  const found: Cite[] = [];
  for (const m of text.matchAll(ARTICLE)) {
    const act = (m[2] ?? "").toUpperCase();
    found.push({ shown: `Art. ${m[1]}${act ? ` ${m[2]}` : ""}`, act, provision: m[1]!.toUpperCase() });
  }
  for (const m of text.matchAll(PARAGRAPH)) {
    const act = (m[2] ?? "").toUpperCase();
    found.push({ shown: `§ ${m[1]}${act ? ` ${m[2]}` : ""}`, act, provision: m[1]!.toUpperCase() });
  }
  for (const m of text.matchAll(ACT_FIRST)) {
    // "OR 97" or "OR Art. 97": skip the one the ARTICLE pass already saw ("Art. 97 OR").
    if (/^\s*Art/.test(m[0].slice(m[1]!.length)) || !/^\d/.test(m[2]!)) continue;
    const act = m[1]!.toUpperCase();
    found.push({ shown: `${m[1]} ${m[2]}`, act, provision: m[2]!.toUpperCase() });
  }
  for (const m of text.matchAll(SR)) found.push({ shown: `SR ${m[1]}`, act: "", provision: "", collection: m[1]! });
  for (const m of text.matchAll(LGBL)) found.push({ shown: `LGBl. ${m[1]!.trim()}`, act: "", provision: "", collection: `LGBL ${m[1]!.trim()}` });
  const seen = new Set<string>();
  return found.filter((c) => !seen.has(c.shown) && seen.add(c.shown));
}

/** The articles and paragraphs `text` names. */
export function citedProvisions(text: string): { act: string; provision: string }[] {
  return citesIn(text).flatMap((c) => (c.provision ? [{ act: c.act, provision: c.provision }] : []));
}

/** The citations in `body` that no provision read this turn covers, as written. */
export function ungroundedCitations(body: string, read: readonly ProvisionRead[]): string[] {
  const articlesInText = new Set<string>();
  const collections = new Set<string>();
  for (const r of read) {
    if (r.act) collections.add(r.act.toUpperCase());
    for (const c of citesIn(r.text)) {
      if (c.provision) articlesInText.add(c.provision);
      if (c.collection) collections.add(c.collection.toUpperCase());
    }
  }
  return citesIn(body)
    .filter((cite) => {
      if (cite.collection) return !collections.has(cite.collection.toUpperCase());
      return !read.some((r) => {
        const sameArticle = r.provision === cite.provision || articlesInText.has(cite.provision);
        if (!sameArticle) return false;
        // An act named in the draft must agree with the act read, unless the act was read by number.
        return !cite.act || !r.act || /^\d/.test(r.act) || r.act === cite.act || !r.provision;
      });
    })
    .map((c) => c.shown);
}

/** Highest "[n]" a draft refers to, or 0. */
export function highestSourceNumber(body: string): number {
  return Math.max(0, ...[...body.matchAll(/\[(\d{1,3})\]/g)].map((m) => Number(m[1])));
}
