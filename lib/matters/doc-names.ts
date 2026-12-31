/**
 * Documents go by their title (QA, 25 Dec 2026, D3: "Use the draft you already
 * have (document 282e9eb8-…)"). The model needs the ids to read and revise a
 * document; the person never sees one.
 */
const UUID = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";
/**
 * The same id with the typographic hyphens and narrow spaces models print. The
 * exact spelling alone let "(id edff969a-…)" through (QA, 31 Dec 2026).
 */
const PRINTED = new RegExp([8, 4, 4, 4, 12].map((n) => `[0-9a-f]{${n}}`).join("[-\\u00ad\\u2010-\\u2015\\u2212\\ufe63\\uff0d]"), "gi");
const BEFORE_ID = /(\(|\b(?:id|no\.?|nr\.?|document|dokument|documento|draft|entwurf|brouillon|bozza|doc)[:#]?)[\u00a0\u2000-\u200b\u202f\u2060\ufeff]+(?=[`*"“«']*[0-9a-f]{8}-)/giu;
/** An id in brackets that was cut short: "(id edff969a…)". It says "id" and mixes digits with letters; a customer number does neither. */
const ID_NOTE = /[ \t]*\(\s*(?:(?:document|dokument|documento|draft|entwurf|brouillon|bozza|doc)\s+)?id\s*[:#]?\s*[`"“«']*(?=[0-9a-f-]*\d)(?=[0-9a-f-]*[a-f])[0-9a-f]{6,8}(?:-[0-9a-f-]*)?(?:…|\.{3})?[`"”»']*\s*(?:,[^()\n]{0,60})?\)/giu;
const plainIds = (text: string) => text.replace(PRINTED, (id) => id.replace(/[^0-9a-f]/gi, "-")).replace(BEFORE_ID, "$1 ");
const NOUN = "(?:the[ \\t]+)?(?:document|dokument|documento|draft|entwurf|brouillon|bozza|doc)(?:[ \\t]+(?:id|no\\.?|nr\\.?))?";
/** An address inside the product, or an id with the words and marks around it. */
const MENTION = new RegExp(
  `(?<path>(?:https?://[^\\s)/]*causius[^\\s)/]*)?/(?:api/|[a-z]{2}/)?matters/[^\\s)\\]]*${UUID}[^\\s)\\]]*)|(?<open>[ \\t]*\\([ \\t]*)?(?:(?<![\\p{L}])(?:${NOUN}|id)[ \\t:#]*)?(?<![\\w/=-])[\`*"“«']*(?<id>${UUID})[\`*"”»']*(?![\\w/-])(?<close>[ \\t]*\\))?`,
  "giu",
);

/** `text` with every internal id replaced by the document's title, or left out when it names none. An id the person's own texts hold is theirs and stays. */
export function withDocumentNames(text: string, docs: readonly { id: string; name: string }[], own: readonly string[] = []): string {
  const names = new Map(docs.map((d) => [d.id.toLowerCase(), d.name]));
  const nameOf = (s: string) => [...s.matchAll(new RegExp(UUID, "gi"))].map((m) => names.get(m[0].toLowerCase())).find(Boolean);
  const shown = plainIds(text);
  const named = shown.replace(MENTION, (whole: string, ...rest: unknown[]) => {
    const g = rest.at(-1) as { path?: string; open?: string; id?: string; close?: string };
    const at = rest.at(-3) as number;
    if (g.id && own.some((t) => t.toLowerCase().includes(g.id!.toLowerCase()))) return whole;
    const name = nameOf(whole);
    const lead = /^[ \t]*/.exec(whole)![0];
    const alone = !(g.open && g.close);
    // Named just before: the title is not said twice.
    if (!name || (!alone && shown.slice(Math.max(0, at - name.length - 6), at).includes(name)))
      return alone ? `${g.open ?? ""}${g.close ?? ""}` : "";
    return alone ? `${g.open ?? lead}“${name}”${g.close ?? ""}` : `${lead}(“${name}”)`;
  });
  return named.replace(/, for tool calls only(?=\))/g, "").replace(ID_NOTE, (note) => (own.some((t) => t.includes(note.trim())) ? note : ""));
}
