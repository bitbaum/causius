/**
 * A reply never opens with the user's own name (round 4, item 10; QA, 7 Dec:
 * a reply to Muster Telecom AG began "Dear Mr Andrew Martin", the user, who
 * is the addressee of the letter being answered).
 *
 * The salutation must not name the owner: not the account name, not a name on
 * the matter's hide list, and not the name the incoming letter addresses.
 */
import { isSalutation } from "./letters";

const HONORIFIC = "(?:Mr|Mrs|Ms|Miss|Mx|Dr|Prof|Herr|Herrn|Frau|Monsieur|Madame|Mademoiselle|Signor|Signora|Signorina|Sig|Sig\\.ra|Dott|Dott\\.ssa)\\.?";
const NAME = "(\\p{Lu}[\\p{L}'’-]+(?:[ \\t]+\\p{Lu}[\\p{L}'’-]+){0,3})";
/** "Dear Mr Andrew Martin", "Sehr geehrte Frau Weber", "Monsieur Martin", "Gentile Signor Rossi". */
const ADDRESSED = new RegExp(
  `^[ \\t>*_]*(?:(?:Dear|Hello|Hi|Sehr[ \\t]+geehrte[rs]?|Liebe[rs]?|Guten[ \\t]+Tag|Bonjour|Ch(?:er|ère)|Gentile|Egregi[oa]|Car[oa]|Buongiorno)[ \\t]+(?:${HONORIFIC}[ \\t]+)+${NAME}|(?:Monsieur|Madame)[ \\t]+${NAME})`,
  "gmu",
);
/** Words in a salutation that never name anyone. */
const GENERIC = new Set(
  "dear hello sir madam sirs madams team customer service support billing department ladies gentlemen sehr geehrte geehrter geehrtes damen herren herr frau liebe lieber guten tag kundendienst kundenservice madame monsieur mesdames messieurs bonjour chère cher gentile gentili egregio egregia signore signori signor signora spettabile buongiorno servizio clienti"
    .split(" "),
);

/** The names the person's own texts are addressed to: in an incoming letter, the user. */
export function addressedNames(own: readonly string[]): string[] {
  const names = new Set<string>();
  for (const text of own) for (const m of text.matchAll(ADDRESSED)) names.add((m[1] ?? m[2]!).trim());
  return [...names];
}

const tokens = (s: string) => (s.match(/\p{L}[\p{L}'’-]{2,}/gu) ?? []).map((w) => w.toLowerCase()).filter((w) => !GENERIC.has(w));

/** Null when the salutation is right; otherwise the refusal for the model. */
export function salutationProblem(body: string, who: { owner: readonly string[]; own: readonly string[] }): string | null {
  const line = body.split("\n").find((l) => isSalutation(l));
  if (!line) return null;
  const names = [...who.owner, ...addressedNames(who.own)];
  const forbidden = new Set(names.flatMap(tokens));
  const hit = tokens(line).find((w) => forbidden.has(w));
  if (!hit) return null;
  return `not stored: the salutation "${line.trim()}" addresses the person you write for, not the recipient. Address the recipient (the company, team or person you write to) or 'Dear Sir or Madam' / 'Sehr geehrte Damen und Herren' / 'Madame, Monsieur' / 'Gentili Signore e Signori', then call draft_document again.`;
}
