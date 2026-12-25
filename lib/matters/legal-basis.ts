/**
 * The legal basis of a letter, and the law already verified in the matter.
 *
 * QA, 25 Dec 2026 (D1): the chat answer named "Art. 102 OR (SR 220)" with its
 * source, the letter drafted next to it named no law at all, and the rewrite
 * turn said the provision "could not be verified". Each turn started from
 * nothing. So a provision an answer cited is carried into every later turn as
 * a source, a letter names its legal basis or says it is unverified, and an
 * answer cannot take a citation back that the matter already holds.
 */
import type { Locale } from "@/i18n/routing";
import { admitsNoSource } from "./answer-check";
import { citedProvisions, ungroundedCitations, type ProvisionRead } from "./draft-grounding";
import { isSalutation, letterSpans } from "./letters";
import type { MatterEvent } from "./store";

export interface VerifiedLaw {
  title: string;
  url: string;
  /** What the answer said with this citation. */
  stated: string;
  /** Cited by the newest answer that cites any law. */
  latest: boolean;
}

const MAX_CARRIED = 8;

/** Text cut into sentences, line by line. "Art. 102" and "Abs. 1" do not end one. */
export function mapSentences(text: string, by: (sentence: string) => string | null): string {
  return text
    .split("\n")
    .flatMap((line) => {
      const kept = line.split(/(?<=[.!?])[ \t]+(?=[\p{Lu}*_"“«])/u).map(by).filter((s): s is string => s !== null);
      // A line that lost every sentence goes; an empty line stays.
      return line.trim() && !kept.join("").trim() ? [] : [kept.join(" ")];
    })
    .join("\n");
}

/**
 * The provisions earlier answers cited with their source, newest first. One
 * that was only read counts when a stored draft cites it.
 */
export function verifiedLaw(events: readonly MatterEvent[], drafts: readonly string[] = []): VerifiedLaw[] {
  const inDrafts = new Set(drafts.flatMap((d) => citedProvisions(d)).map((c) => c.provision));
  const found = new Map<string, VerifiedLaw>();
  let latestSeen = false;
  for (const e of [...events].reverse()) {
    if (e.kind !== "message" || e.role !== "assistant") continue;
    let here = false;
    const add = (s: { id: string; title: string; url: string }, cited: boolean) => {
      const provisions = citedProvisions(s.title);
      if (!provisions.length || found.has(s.url)) return;
      if (!cited && !provisions.some((p) => inDrafts.has(p.provision))) return;
      let stated = "";
      mapSentences(e.text, (x) => {
        if (!stated && x.includes(`[${s.id}]`)) stated = x.replace(/\s*\[\d+\]/g, "").trim();
        return x;
      });
      here ||= cited;
      found.set(s.url, { title: s.title, url: s.url, stated: stated.slice(0, 400), latest: cited && !latestSeen });
    };
    for (const s of e.sources ?? []) add(s, true);
    for (const s of e.consulted ?? []) add(s, false);
    latestSeen ||= here;
  }
  return [...found.values()].slice(0, MAX_CARRIED);
}

/** The verified provisions as `ungroundedCitations` reads them. */
export function asProvisionsRead(law: readonly VerifiedLaw[]): ProvisionRead[] {
  return law.map((l) => ({ act: "", provision: "", text: l.title }));
}

/** What the model is told of them; they are sources [1] … [n] of the turn. */
export function verifiedLawNote(law: readonly VerifiedLaw[]): string {
  return [
    "Law already verified in this matter, read from the official text in an earlier turn. Cite it with these numbers. Never say it could not be found or verified, and never contradict it:",
    ...law.map((l, i) => `[${i + 1}] ${l.title} — ${l.url}${l.stated ? `\n  Stated earlier: ${l.stated}` : ""}`),
    "A letter you draft or rewrite names the provision it rests on near the start, by article and act (not by [n]).",
  ].join("\n");
}

/** True when every provision `text` cites is one of `law`. */
export function restsOn(text: string, law: readonly VerifiedLaw[]): boolean {
  return law.length > 0 && ungroundedCitations(text, asProvisionsRead(law)).length === 0;
}

const UNVERIFIED = /\bunverified\b|\bnot\s+(?:been\s+)?verified\b|\bnicht\s+(?:über|ge)prüft\b|\bnicht\s+verifiziert\b|\bungeprüft\b|\bnon\s+vérifiée?s?(?!\p{L})|\bnon\s+verificat[aoei]\b/iu;
const LAW_WORD = /\blaw\b|\blegal\s+basis\b|recht(?:s|\b)|\bdroit\b|\bbase\s+légale\b|\bdiritto\b|\bbase\s+giuridica\b/iu;
const ASSUMES = /\bassum(?:e|es|ed|ing)\b|\bgehen?\b[^.\n]{0,20}\bdavon\s+aus\b|\bnehmen?\b[^.\n]{0,60}\ban\b|\bpars\s+du\s+principe\b|\bsuppos\w+|\bprésum\w+|\bpresuppost\w+|\bpresum\w+/iu;

const some = (body: string, test: (paragraph: string) => boolean) => body.split(/\n/).some(test);
const saysUnverified = (body: string) => some(body, (p) => UNVERIFIED.test(p) && LAW_WORD.test(p));
const saysAssumed = (body: string) => some(body, (p) => ASSUMES.test(p) && LAW_WORD.test(p));

/** The letter names a provision, or says its basis is unverified. */
export function hasLegalBasis(body: string): boolean {
  return citedProvisions(body).length > 0 || saysUnverified(body);
}

type Country = "CH" | "LI";
const WORDS: Record<Locale, { basis: (c: string) => string; assumed: Record<Country, string>; unverified: string; unset: string }> = {
  en: {
    basis: (c) => `Legal basis: ${c}.`,
    assumed: { CH: "I assume that Swiss law applies.", LI: "I assume that Liechtenstein law applies." },
    unverified: "[Legal basis: unverified. Check it before sending.]",
    unset: "[Legal basis: unverified. The applicable law is not set: name the law you assume before sending.]",
  },
  de: {
    basis: (c) => `Rechtsgrundlage: ${c}.`,
    assumed: { CH: "Ich gehe davon aus, dass schweizerisches Recht gilt.", LI: "Ich gehe davon aus, dass liechtensteinisches Recht gilt." },
    unverified: "[Rechtsgrundlage: nicht überprüft. Bitte vor dem Versand prüfen.]",
    unset: "[Rechtsgrundlage: nicht überprüft. Das anwendbare Recht ist nicht festgelegt: Bitte vor dem Versand angeben, von welchem Recht Sie ausgehen.]",
  },
  fr: {
    basis: (c) => `Base légale : ${c}.`,
    assumed: { CH: "Je pars du principe que le droit suisse s'applique.", LI: "Je pars du principe que le droit liechtensteinois s'applique." },
    unverified: "[Base légale : non vérifiée. À vérifier avant l'envoi.]",
    unset: "[Base légale : non vérifiée. Le droit applicable n'est pas défini : indiquez avant l'envoi le droit que vous supposez applicable.]",
  },
  it: {
    basis: (c) => `Base giuridica: ${c}.`,
    assumed: { CH: "Parto dal presupposto che si applichi il diritto svizzero.", LI: "Parto dal presupposto che si applichi il diritto del Liechtenstein." },
    unverified: "[Base giuridica: non verificata. Da verificare prima dell'invio.]",
    unset: "[Base giuridica: non verificata. Il diritto applicabile non è definito: indichi prima dell'invio quale diritto presume applicabile.]",
  },
};

const countryOf = (law: { title: string; url: string }): Country =>
  /\bLGBl\b|\(LI\)\s*$/.test(law.title) || /gesetze\.li/.test(law.url) ? "LI" : "CH";

/** The provisions a letter without any should name: those a stored draft names, else those of the newest answer. */
function basisFor(law: readonly VerifiedLaw[], drafts: readonly string[]): VerifiedLaw[] {
  const inDrafts = new Set(drafts.flatMap((d) => citedProvisions(d)).map((c) => c.provision));
  const named = law.filter((l) => citedProvisions(l.title).some((p) => inDrafts.has(p.provision)));
  return (named.length ? named : law.filter((l) => l.latest)).slice(0, 3);
}

/**
 * The letter with its legal basis stated right after the salutation when the
 * model left it out, and with the law it assumes when the matter has none set.
 * A text that is not a letter is returned as it is.
 */
export function withLegalBasis(
  body: string,
  o: { lang: Locale; jurisdiction: string | null | undefined; law: readonly VerifiedLaw[]; sources: readonly { title: string; url: string }[]; drafts?: readonly string[] },
): string {
  if (!letterSpans(body).length) return body;
  const words = WORDS[o.lang];
  const add: string[] = [];
  let countryFrom: { title: string; url: string } | undefined;
  if (!hasLegalBasis(body)) {
    const basis = basisFor(o.law, o.drafts ?? []);
    if (basis.length) {
      add.push(words.basis(basis.map((l) => l.title).join("; ")));
      countryFrom = basis[0];
    } else add.push(o.jurisdiction ? words.unverified : words.unset);
  } else {
    const cited = new Set(citedProvisions(body).map((c) => c.provision));
    countryFrom = o.sources.find((s) => citedProvisions(s.title).some((p) => cited.has(p.provision)));
  }
  if (!o.jurisdiction && countryFrom && !saysAssumed(body)) add.push(words.assumed[countryOf(countryFrom)]);
  if (!add.length) return body;
  const lines = body.split("\n");
  const at = lines.findIndex((l) => isSalutation(l));
  lines.splice(at + 1, 0, "", add.join(" "), ...(lines[at + 1]?.trim() ? [""] : []));
  return lines.join("\n");
}

/** Said to the model once when its letter names no legal basis though law is at hand. */
export function legalBasisRewrite(titles: readonly string[], jurisdictionSet: boolean): string {
  return `not stored: the letter states no legal basis. Near the start, name in one plain, neutral sentence the provision it rests on, by article and act${titles.length ? ` (at hand: ${titles.slice(0, 6).join("; ")})` : ""}${jurisdictionSet ? "" : ", and say which country's law you assume applies, since none is set"}. If none of them fits, write that the legal basis is unverified. Then call draft_document again.`;
}

const STANDS: Record<Locale, (c: string) => string> = {
  en: (c) => `The legal basis cited earlier in this matter stands: ${c}.`,
  de: (c) => `Die in dieser Sache bereits belegte Rechtsgrundlage gilt weiterhin: ${c}.`,
  fr: (c) => `La base légale déjà citée dans ce dossier reste valable : ${c}.`,
  it: (c) => `La base giuridica già citata in questa pratica resta valida: ${c}.`,
};

/**
 * An answer that says a provision could not be verified, though the matter
 * holds it verified, says instead that it stands. In a rewrite turn every such
 * sentence is one; elsewhere only one that names a verified provision, since
 * another rule may honestly not have been found.
 */
export function withoutContradiction(text: string, o: { law: readonly VerifiedLaw[]; rewriting: boolean; lang: Locale }): string {
  if (!o.law.length) return text;
  const held = new Set(o.law.flatMap((l) => citedProvisions(l.title)).map((c) => c.provision));
  let said = false;
  return mapSentences(text, (s) => {
    if (!admitsNoSource(s) || !(o.rewriting || citedProvisions(s).some((c) => held.has(c.provision)))) return s;
    if (said) return null;
    said = true;
    const basis = basisFor(o.law, []);
    const shown = (basis.length ? basis : o.law.slice(0, 3)).map((l) => `${l.title} [${o.law.indexOf(l) + 1}]`);
    return `${/^\s*(?:[-*•]\s+|\d+[.)]\s+)?/.exec(s)![0]}${STANDS[o.lang](shown.join("; "))}`;
  });
}
