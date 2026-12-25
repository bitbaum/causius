/**
 * Documents go by their title (QA, 25 Dec 2026, D3: "Use the draft you already
 * have (document 282e9eb8-…)"). The model needs the ids to read and revise a
 * document; the person never sees one.
 */
const UUID = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";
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
  return text.replace(MENTION, (whole: string, ...rest: unknown[]) => {
    const g = rest.at(-1) as { path?: string; open?: string; id?: string; close?: string };
    const at = rest.at(-3) as number;
    if (g.id && own.some((t) => t.toLowerCase().includes(g.id!.toLowerCase()))) return whole;
    const name = nameOf(whole);
    const lead = /^[ \t]*/.exec(whole)![0];
    const alone = !(g.open && g.close);
    // Named just before: the title is not said twice.
    if (!name || (!alone && text.slice(Math.max(0, at - name.length - 6), at).includes(name)))
      return alone ? `${g.open ?? ""}${g.close ?? ""}` : "";
    return alone ? `${g.open ?? lead}“${name}”${g.close ?? ""}` : `${lead}(“${name}”)`;
  });
}
