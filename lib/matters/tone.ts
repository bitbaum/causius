/**
 * The tone of what the agent writes in the person's name.
 *
 * Found on the live site (6 Dec 2026): a draft to a bank warned of escalation
 * to a regulator and of a sanctions breach. A letter like that closes doors and
 * is the person's name on an accusation nobody checked. The system prompt now
 * says how letters are written (polite, factual, firm; a regulator or an
 * ombudsman only as a neutral next step); this is the backstop that does not
 * rely on the model remembering: a draft or an approval summary that threatens
 * or accuses is not stored, and the model is told to rewrite it.
 *
 * Words the person's OWN documents use are theirs to use: a term that appears
 * in what they wrote or attached is not flagged.
 */

type Rule = { kind: string; pattern: RegExp };

const RULES: readonly Rule[] = [
  // Escalation as a warning
  { kind: "escalation", pattern: /\b(?:will|shall|would|may)\s+(?:be\s+)?(?:escalated|referred\s+to)\b|\b(?:we|i)\s+(?:will|shall|must|intend\s+to)\s+(?:escalate|refer\s+(?:this|the\s+matter))\b/i },
  { kind: "escalation", pattern: /\bwird\s+(?:an\s+\S+\s+)?(?:eskaliert|weitergeleitet)\b|\b(?:wir|ich)\s+werden\s+(?:dies\s+|das\s+|den\s+fall\s+)?(?:eskalieren|weiterleiten)\b/i },
  { kind: "escalation", pattern: /\bsera\s+(?:escaladée?|transmise?\s+à)\b|\bnous\s+(?:allons|devrons)\s+(?:escalader|saisir)\b|\bje\s+(?:vais|devrai)\s+(?:escalader|saisir)\b/i },
  { kind: "escalation", pattern: /\bsarà\s+(?:escalat[oa]|inoltrat[oa]\s+a)\b|\b(?:ci\s+rivolgeremo|mi\s+rivolgerò)\s+(?:subito\s+)?(?:a|alla|al)\b[^.]{0,40}\b(?:se\s+non|qualora)\b/i },
  // Accusation of breach, fraud, sanctions, bad faith
  { kind: "accusation", pattern: /\b(?:in\s+)?breach(?:es|ed)?\s+of\b|\bviolat(?:e|ed|es|ion\s+of)\b|\bsanctions?\b|\bfraud(?:ulent(?:ly)?)?\b|\bbad\s+faith\b|\bmoney\s+laundering\b/i },
  { kind: "accusation", pattern: /\bverstoss(?:es)?\s+gegen\b|\bverstoß\b|\bsanktion(?:en)?\b|\bbetrug\b|\bbetrügerisch\b|\bbösgläubig\b|\bböswillig\b|\bgeldwäsche\b/i },
  { kind: "accusation", pattern: /\bviolation\s+de\b|\bmanquement\s+(?:grave\s+)?à\b|\bsanctions?\b|\bfraude\b|\bfrauduleu(?:x|se)\b|\bmauvaise\s+foi\b|\bblanchiment\b/i },
  { kind: "accusation", pattern: /\bviolazione\s+(?:di|della|del|dei)\b|\bsanzion[ei]\b|\bfrode\b|\bfraudolent[oae]\b|\bmala\s+fede\b|\briciclaggio\b/i },
  // A threat
  { kind: "threat", pattern: /\b(?:we|i)\s+will\s+(?:report|denounce|sue)\s+you\b|\breport\s+(?:you|this|the\s+matter)\s+to\s+the\s+(?:police|authorities|prosecutor)\b|\blegal\s+action\s+(?:unless|if\s+you)\b|\b(?:unless|otherwise)\b[^.]{0,60}\blegal\s+(?:action|proceedings|steps)\b|\bfailure\s+to\s+(?:comply|respond|pay)\b[^.]{0,40}\bwill\s+result\b/i },
  { kind: "threat", pattern: /\b(?:wir|ich)\s+werden\s+sie\s+(?:anzeigen|verklagen)\b|\banzeige\s+(?:erstatten|erstattet)\b|\brechtliche\s+schritte\b[^.]{0,60}\b(?:wenn|falls|sofern|andernfalls)\b|\b(?:andernfalls|ansonsten)\b[^.]{0,60}\brechtliche\s+schritte\b/i },
  { kind: "threat", pattern: /\bnous\s+(?:vous\s+)?(?:dénoncerons|poursuivrons)\b|\bpoursuites?\s+(?:judiciaires\s+)?(?:si|à\s+défaut)\b|\bà\s+défaut\b[^.]{0,60}\b(?:action\s+en\s+justice|poursuites|mesures\s+judiciaires)\b/i },
  { kind: "threat", pattern: /\bvi\s+denunceremo\b|\bazioni?\s+legali?\s+(?:se|qualora|in\s+caso\s+contrario)\b|\bin\s+caso\s+contrario\b[^.]{0,60}\b(?:azioni?\s+legali|vie\s+legali)\b/i },
];

export interface ToneProblem {
  kind: "escalation" | "accusation" | "threat";
  /** The words found, for the model to rewrite. */
  found: string;
}

/** The threats and accusations in `text`, except words the person's own texts use. */
export function toneProblems(text: string, options: { own?: readonly string[] } = {}): ToneProblem[] {
  const own = (options.own ?? []).join("\n").toLowerCase();
  const found: ToneProblem[] = [];
  for (const { kind, pattern } of RULES) {
    const hit = pattern.exec(text);
    if (!hit) continue;
    // A word the person's own documents use is theirs: a sanctions letter about sanctions.
    const word = hit[0].toLowerCase().replace(/\s+/g, " ");
    if (own && (own.includes(word) || own.replace(/\s+/g, " ").includes(word))) continue;
    found.push({ kind: kind as ToneProblem["kind"], found: hit[0] });
  }
  return found;
}

/** What the model is told when its text is not stored: one instruction, no apology. */
export function toneRewrite(problems: readonly ToneProblem[]): string {
  const words = [...new Set(problems.map((p) => `"${p.found}"`))].join(", ");
  return `not stored: the text contains ${words}, which reads as a warning or an accusation. Write it again, polite, factual and firm: the facts, what the person asks, a reasonable date, and what they will do next if there is no answer. A regulator, ombudsman or card dispute may appear only as a neutral next step ("if we do not hear back, the next step would be a complaint to X"), never as a warning, and never as an accusation of breach, fraud, sanctions or bad faith unless the person's own documents say so.`;
}
