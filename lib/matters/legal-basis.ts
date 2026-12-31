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
interface Words {
  basis: (c: string) => string;
  assumed: Record<Country, string>;
  /** In a letter: a provision the chat named that nobody read. */
  named: (c: string) => string;
  /** The same at the head of an answer. */
  lead: (c: string) => string;
  unverified: string;
  unset: string;
}
const WORDS: Record<Locale, Words> = {
  en: {
    basis: (c) => `Legal basis: ${c}.`,
    assumed: { CH: "I assume that Swiss law applies.", LI: "I assume that Liechtenstein law applies." },
    named: (c) => `[Legal basis: ${c}, not verified. Check it before sending.]`,
    lead: (c) => `Legal basis: ${c}, not verified.`,
    unverified: "[Legal basis: unverified. Check it before sending.]",
    unset: "[Legal basis: unverified. The applicable law is not set: name the law you assume before sending.]",
  },
  de: {
    basis: (c) => `Rechtsgrundlage: ${c}.`,
    assumed: { CH: "Ich gehe davon aus, dass schweizerisches Recht gilt.", LI: "Ich gehe davon aus, dass liechtensteinisches Recht gilt." },
    named: (c) => `[Rechtsgrundlage: ${c}, nicht überprüft. Bitte vor dem Versand prüfen.]`,
    lead: (c) => `Rechtsgrundlage: ${c}, nicht überprüft.`,
    unverified: "[Rechtsgrundlage: nicht überprüft. Bitte vor dem Versand prüfen.]",
    unset: "[Rechtsgrundlage: nicht überprüft. Das anwendbare Recht ist nicht festgelegt: Bitte vor dem Versand angeben, von welchem Recht Sie ausgehen.]",
  },
  fr: {
    basis: (c) => `Base légale : ${c}.`,
    assumed: { CH: "Je pars du principe que le droit suisse s'applique.", LI: "Je pars du principe que le droit liechtensteinois s'applique." },
    named: (c) => `[Base légale : ${c}, non vérifiée. À vérifier avant l'envoi.]`,
    lead: (c) => `Base légale : ${c}, non vérifiée.`,
    unverified: "[Base légale : non vérifiée. À vérifier avant l'envoi.]",
    unset: "[Base légale : non vérifiée. Le droit applicable n'est pas défini : indiquez avant l'envoi le droit que vous supposez applicable.]",
  },
  it: {
    basis: (c) => `Base giuridica: ${c}.`,
    assumed: { CH: "Parto dal presupposto che si applichi il diritto svizzero.", LI: "Parto dal presupposto che si applichi il diritto del Liechtenstein." },
    named: (c) => `[Base giuridica: ${c}, non verificata. Da verificare prima dell'invio.]`,
    lead: (c) => `Base giuridica: ${c}, non verificata.`,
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

const LABEL = /^[\s>*_[]*(?:legal\s+basis|rechtsgrundlagen?|gesetzliche\s+grundlage|base\s+(?:légale|juridique)|base\s+(?:giuridica|legale))\s*[*_]*\s*:/iu;
const ASSUMED = new Set(Object.values(WORDS).flatMap((w) => Object.values(w.assumed)));

/** Every sentence of `body` that only states or labels its basis goes; the server writes the one that stays. */
export function withoutBasisLabels(body: string): string {
  const out = body
    .replace(/\[([^\]\n]*)\]/g, (whole, inner: string) => (LABEL.test(inner) || (UNVERIFIED.test(inner) && LAW_WORD.test(inner)) ? "" : whole))
    .split("\n")
    .map((line) => ({ line, kept: mapSentences(line, (x) => (LABEL.test(x) || ASSUMED.has(x.trim()) || (UNVERIFIED.test(x) && LAW_WORD.test(x)) ? null : x)) }));
  if (out.every((l) => l.line === l.kept) && out.map((l) => l.line).join("\n") === body) return body;
  return out.map((l) => l.kept).join("\n").replace(/\n{3,}/g, "\n\n");
}

/** The first paragraph after the salutation. */
function opening(body: string): string {
  const lines = body.split("\n");
  const from = lines.findIndex((l) => isSalutation(l)) + 1;
  const start = lines.findIndex((l, i) => i >= from && l.trim());
  if (start < 0) return "";
  const end = lines.findIndex((l, i) => i > start && !l.trim());
  return lines.slice(start, end < 0 ? undefined : end).join("\n");
}

type Provision = { act: string; provision: string };
type Titled = { title: string; url: string };
/** The same act under its French or Italian name: a French letter cites "Art. 102 CO". */
const GERMAN: Record<string, string> = { CO: "OR", CC: "ZGB", LP: "SCHKG", CPC: "ZPO", CST: "BV" };
const act = (a: string) => GERMAN[a] ?? a;
const same = (a: Provision, b: Provision) => a.provision === b.provision && (!a.act || !b.act || act(a.act) === act(b.act));
const names = (text: string, p: Provision) => citedProvisions(text).some((c) => same(c, p));
/** The source that holds `p`: one that names the same act before one that names none. */
const sourceOf = (p: Provision, sources: readonly Titled[]) =>
  sources.find((s) => citedProvisions(s.title).some((c) => c.act && p.act && same(c, p))) ?? sources.find((s) => names(s.title, p));

/** What a text rests on: the sources behind the provisions it cites, and those it cites that nobody read. */
export interface CitedLaw {
  verified: Titled[];
  /** As shown: "Art. 102 OR (SR 220)". */
  unverified: string[];
}

const MAX_BASIS = 3;

/** The law `text` cites, split by whether one of `read` (the law read or already verified) holds it. */
export function citedLaw(text: string, read: readonly Titled[]): CitedLaw {
  const verified: Titled[] = [];
  const unverified: string[] = [];
  for (const p of citedProvisions(text)) {
    const source = sourceOf(p, read);
    if (source) {
      if (!verified.includes(source)) verified.push(source);
    } else if (p.act) {
      // Without its act a provision says nothing.
      const written = new RegExp(`(?<!\\p{L})(?:art[\\p{L}.]*|§)\\s*${p.provision}(?![\\p{L}\\d])[^.;,()\\n]{0,30}?\\s${p.act}(?:\\s*\\((?:SR|RS)\\s*[\\d.]+\\))?`, "iu").exec(text)?.[0];
      const shown = written ?? `Art. ${p.provision.toLowerCase()} ${p.act}`;
      if (!unverified.includes(shown)) unverified.push(shown);
    }
  }
  return { verified: verified.slice(0, MAX_BASIS), unverified: unverified.slice(0, MAX_BASIS) };
}

/** The law of the newest answer that cites any, for a letter written after it. */
export function lawInChat(answers: readonly string[], read: readonly Titled[]): CitedLaw {
  for (const text of [...answers].reverse()) {
    const cited = citedLaw(text, read);
    if (cited.verified.length || cited.unverified.length) return cited;
  }
  return { verified: [], unverified: [] };
}

/**
 * The letter with its legal basis as the first thing after the salutation, and
 * with the law it assumes when the matter has none set. The label is written
 * here and nowhere else, so it is there once: the verified provisions when
 * there are any, else the ones the chat named, marked as not verified, else
 * "unverified". A text that is not a letter is returned as it is.
 */
export function withLegalBasis(
  body: string,
  o: {
    lang: Locale;
    jurisdiction: string | null | undefined;
    law: readonly VerifiedLaw[];
    sources: readonly Titled[];
    drafts?: readonly string[];
    /** What the chat cites: the letter opens with the same. */
    chat?: CitedLaw;
  },
): string {
  if (!letterSpans(body).length) return body;
  const words = WORDS[o.lang];
  const read = [...o.law, ...o.sources];
  const text = withoutBasisLabels(body);
  const opens = opening(text);
  const own = citedLaw(body, read);
  const chat = o.chat ?? { verified: [], unverified: [] };
  const unique = (list: readonly Titled[]) => list.filter((s, i) => list.findIndex((x) => x.title === s.title) === i);
  const groups = [unique([...own.verified, ...chat.verified]), basisFor(o.law, o.drafts ?? [])];
  const basis: Titled[] = groups.find((g) => g.length) ?? [];
  // What the first paragraph already names in its own words is not said again.
  const missing = basis.filter((s) => !citedProvisions(s.title).some((p) => names(opens, p))).slice(0, MAX_BASIS);
  const add: string[] = [];
  if (basis.length) {
    if (missing.length) add.push(words.basis(missing.map((s) => s.title).join("; ")));
  } else {
    // A rewrite keeps what the letter it rewrites named, with the same mark.
    const named = [own.unverified, chat.unverified, ...(o.drafts ?? []).map((d) => citedLaw(d, read).unverified)].find((g) => g.length);
    add.push(named ? words.named(named.join("; ")) : o.jurisdiction ? words.unverified : words.unset);
  }
  if (!o.jurisdiction && basis.length && !saysAssumed(text)) add.push(words.assumed[countryOf(basis[0]!)]);
  if (!add.length) return text;
  const lines = text.split("\n");
  const at = lines.findIndex((l) => isSalutation(l));
  const rest = lines.slice(at + 1);
  while (rest.length && !rest[0]!.trim()) rest.shift();
  return [...lines.slice(0, at + 1), "", add.join(" "), "", ...rest].join("\n");
}

/**
 * The answer with the law first (QA, 31 Dec 2026: the provision stood in the
 * fourth paragraph). An answer that cites law opens with it; one that hands
 * over a letter opens with the letter's basis.
 */
export function leadWithLaw(answer: string, o: { lang: Locale; read: readonly (Titled & { id: string })[]; letter?: CitedLaw }): string {
  const first = answer.split(/\n\s*\n/).find((p) => p.trim() && !/^\s*#{1,6}\s[^\n]*$/.test(p)) ?? "";
  if (citedProvisions(first).length) return answer;
  const cited = citedLaw(answer, o.read);
  const law = cited.verified.length || cited.unverified.length ? cited : (o.letter ?? cited);
  const words = WORDS[o.lang];
  const ids = new Map(o.read.map((s) => [s.title, s.id]));
  if (law.verified.length) return `${words.basis(law.verified.map((s) => `${s.title}${ids.has(s.title) ? ` [${ids.get(s.title)}]` : ""}`).join("; "))}\n\n${answer}`;
  if (law.unverified.length) return `${words.lead(law.unverified.join("; "))}\n\n${answer}`;
  return answer;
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
