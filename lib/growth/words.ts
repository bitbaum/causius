import { fill, type MailDraft, type Post, type Prospect } from "@bitbaum/adminkit/growth";
import { brand, CANONICAL_URL } from "../site";

/**
 * What Causius writes to an organisation and posts about itself: drafts, which
 * the owner reads, edits and sends. Nothing here is sent by a machine.
 *
 * Every sentence says what works today and links the page that shows it. No
 * customers, results or figures: there are none to name. The drafts have not
 * been read by a lawyer (`marketing` in lib/compliance/registry.ts), and the
 * screens say so.
 */
export type Segment = "sales" | "partners";
type Lang = "de" | "en";
type Step = { subject: string; body: string };

const url = (lang: Lang, path: string) => `${CANONICAL_URL}/${lang}${path}`;

const STEPS: Record<Segment, Record<Lang, readonly Step[]>> = {
  sales: {
    en: [
      { subject: "Settling a commercial dispute", body: "{hook}\n\n{brand} has a room for this: each side writes down its view in private, and both get the same settlement options, with neither seeing the other's notes. It gives legal information, not legal advice, and it is in beta.\n\n{ask}\n\nWhat it does, with an invented example: {settlement}" },
      { subject: "An invented example", body: "To make my last message concrete: the page below holds a finished example with an invented contract dispute, so you can judge the result without typing anything.\n\n{ask}\n\n{settlement}" },
      { subject: "A clause for new contracts", body: "One thing you can use without us: a short clause that asks both sides to try a settlement first. It is a draft for your counsel to check, not advice.\n\n{clause}" },
      { subject: "Closing my file", body: "I have not heard from you, so I will not write again. If a dispute comes up later, the page is here: {settlement}" },
    ],
    de: [
      { subject: "Streit im Geschäft beilegen", body: "{hook}\n\n{brand} hat dafür einen Raum: Jede Seite schreibt ihre Sicht für sich auf, und beide erhalten dieselben Vorschläge für eine Einigung, ohne die Notizen der anderen zu sehen. {brand} gibt rechtliche Informationen, keine Rechtsberatung, und ist in der Beta.\n\n{ask}\n\nWas es tut, mit einem erfundenen Beispiel: {settlement}" },
      { subject: "Ein erfundenes Beispiel", body: "Damit meine letzte Nachricht greifbar wird: Auf der Seite unten steht ein fertiges Beispiel mit einem erfundenen Vertragsstreit. So können Sie das Ergebnis beurteilen, ohne etwas einzugeben.\n\n{ask}\n\n{settlement}" },
      { subject: "Eine Klausel für neue Verträge", body: "Etwas, das Sie ohne uns verwenden können: eine kurze Klausel, die beide Seiten zuerst eine Einigung versuchen lässt. Sie ist ein Entwurf, den Ihre Rechtsberatung prüfen sollte.\n\n{clause}" },
      { subject: "Ich schliesse die Akte", body: "Ich habe nichts von Ihnen gehört und schreibe deshalb nicht mehr. Falls später ein Streit aufkommt, ist die Seite hier: {settlement}" },
    ],
  },
  partners: {
    en: [
      { subject: "Working together on disputes", body: "{hook}\n\n{brand} helps people and firms sort out a legal matter and lets them choose a lawyer or mediator themselves. The directory is new and empty today. Providers bill their clients directly; {brand} takes no cut.\n\n{ask}\n\nHow it works for you: {lawyers}" },
      { subject: "How a listing works", body: "A short addition: a listing says who you are and what you do, and a register entry is shown as checked only after we have compared it with the public register.\n\n{ask}\n\n{helpers}" },
      { subject: "What a client brings along", body: "Somebody who comes through {brand} brings a sorted file: the letters, the dates and what they have already asked. You decide whether to take the matter.\n\n{lawyers}" },
      { subject: "Closing my file", body: "I have not heard from you, so I will not write again. The page stays here if it becomes useful: {lawyers}" },
    ],
    de: [
      { subject: "Zusammenarbeit bei Streitfällen", body: "{hook}\n\n{brand} hilft Personen und Firmen, eine Rechtssache zu ordnen, und lässt sie selbst eine Anwältin oder einen Mediator wählen. Das Verzeichnis ist neu und heute leer. Anbietende stellen direkt Rechnung; {brand} nimmt keinen Anteil.\n\n{ask}\n\nSo funktioniert es für Sie: {lawyers}" },
      { subject: "So funktioniert ein Eintrag", body: "Eine kurze Ergänzung: Ein Eintrag sagt, wer Sie sind und was Sie tun. Ein Registereintrag gilt erst als geprüft, wenn wir ihn mit dem öffentlichen Register verglichen haben.\n\n{ask}\n\n{helpers}" },
      { subject: "Was Ihre Klientschaft mitbringt", body: "Wer über {brand} kommt, bringt eine geordnete Akte mit: die Briefe, die Daten und die bisherigen Fragen. Sie entscheiden, ob Sie den Fall übernehmen.\n\n{lawyers}" },
      { subject: "Ich schliesse die Akte", body: "Ich habe nichts von Ihnen gehört und schreibe deshalb nicht mehr. Die Seite bleibt hier, falls sie nützlich wird: {lawyers}" },
    ],
  },
};

const GREETING: Record<Lang, (name?: string) => string> = {
  en: (name) => `Hello${name ? ` ${name}` : ""}`,
  de: (name) => `Guten Tag${name ? ` ${name}` : ""}`,
};

/** The draft for one touch (0 to 3). `from` signs it; without a name the slot stays open and the draft is flagged. */
export function draftFor(prospect: Prospect, step: number, name: string | undefined, from: string | null): MailDraft {
  const lang: Lang = prospect.language === "de" ? "de" : "en";
  const steps = STEPS[prospect.segment === "partners" ? "partners" : "sales"][lang];
  const { subject, body } = steps[Math.min(step, steps.length - 1)];
  const text = `${GREETING[lang](name ?? prospect.contact.name)}\n\n${body}\n\n${from ?? "{yourName}"}`;
  return {
    subject,
    body: fill(text, {
      brand: brand.name,
      hook: prospect.hook,
      ask: prospect.ask,
      settlement: url(lang, "/settlement"),
      clause: url(lang, "/clause"),
      lawyers: url(lang, "/for-lawyers"),
      helpers: url(lang, "/helpers"),
    }),
  };
}

const POSTS: readonly { id: string; path: string; audience: string; en: string; de: string }[] = [
  {
    id: "settlement", path: "/settlement", audience: "Businesses",
    en: "Two sides, one contract, two versions of what happened. {brand} lets each side write its view in private and shows both the same settlement options. In beta. Legal information, not legal advice.",
    de: "Zwei Seiten, ein Vertrag, zwei Versionen der Geschichte. Bei {brand} schreibt jede Seite ihre Sicht für sich auf, und beide sehen dieselben Vorschläge für eine Einigung. In der Beta. Rechtliche Information, keine Rechtsberatung.",
  },
  {
    id: "clause", path: "/clause", audience: "Founders",
    en: "Most contracts say which court decides. Few say: talk first. Here is a short settlement clause to copy and take to your counsel.",
    de: "Viele Verträge sagen, welches Gericht entscheidet. Wenige sagen: zuerst reden. Hier ist eine kurze Klausel dafür, zum Kopieren und Prüfenlassen.",
  },
  {
    id: "letter", path: "/cases/new", audience: "Everybody",
    en: "An official letter usually hides one date that matters. {brand} reads the letter and shows the deadline with the sentence it comes from. In beta. Legal information, not legal advice.",
    de: "In einem amtlichen Brief zählt oft ein Datum. {brand} liest den Brief und zeigt die Frist mit dem Satz, aus dem sie stammt. In der Beta. Rechtliche Information, keine Rechtsberatung.",
  },
];

/** One post per topic and language, each with its link and the page its facts are on. */
export function posts(): Post[] {
  return POSTS.flatMap((p) =>
    (["en", "de"] as const).map((lang) => {
      const link = url(lang, p.path);
      return { id: `${p.id}-${lang}`, channel: "linkedin" as const, language: lang, audience: p.audience, body: `${fill(p[lang], { brand: brand.name })}\n\n${link}`, link, source: link };
    }),
  );
}
