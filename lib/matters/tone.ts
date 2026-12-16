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

import { numberValue } from "./draft-facts";
import { letterSpans } from "./letters";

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
  // Withholding payment as leverage (live, 7 Dec, QA matter B); the person's own words saying they withhold excuse it.
  { kind: "threat", pattern: /\bwithhold(?:ing)?\s+(?:the\s+|my\s+|any\s+)?payments?\b/i },
  { kind: "threat", pattern: /\bzahlung(?:en)?\s+(?:\w+\s+){0,3}(?:zurückbehalten|zurückhalten|zurückzuhalten)\b|\b(?:halte|behalte)\s+(?:ich\s+)?(?:die\s+)?zahlung(?:en)?\s+(?:\w+\s+){0,3}zurück\b/i },
  { kind: "threat", pattern: /\b(?:suspend(?:re|s|ons)|reten(?:ir|ons)|retiens)\s+(?:le\s+|mon\s+)?paiement\b/i },
  { kind: "threat", pattern: /\b(?:sospend(?:ere|o|iamo)|tratten(?:ere|go|iamo))\s+(?:il\s+)?pagamento\b/i },
];

/**
 * Only in a letter to a company: a formal objection reads as a procedure
 * started against them (live, 7 Dec: "Please treat this as a provisional
 * objection"). Einsprache and Rechtsvorschlag belong to a Zahlungsbefehl: the
 * person's own documents must hold one.
 */
const COMPANY_RULES: readonly { pattern: RegExp; unless?: RegExp }[] = [
  { pattern: /\b(?:provisional|formal)\s+objection\b/i },
  { pattern: /\b(?:Einsprache|Rechtsvorschlag)\b/i, unless: /zahlungsbefehl/i },
];

/**
 * Hints: a letter to a company that mentions further steps, rights, a regulator
 * or a court reads as a veiled warning even with no threat in it (live, 6 Dec:
 * "I will consider whether further action - such as ... consumer-protection
 * avenues - is warranted"). Escalation is suggested to the person, in the chat
 * answer, never inside the letter. The person's own words do not excuse a hint.
 */
const HINTS: readonly RegExp[] = [
  // en
  /\b(?:further|other|additional|more|next)\s+(?:legal\s+)?(?:action|steps|measures|remedies|avenues|options)\b/i,
  /\b(?:consider(?:ing)?|weigh(?:ing)?|reserv(?:e|ing)|explor(?:e|ing))\b[^.]{0,40}\b(?:action|rights?|options|steps|remedies)\b/i,
  /\bconsumer[\s-]+protection\b|\bregulators?\b|\bombuds(?:man|person|men)\b|\bsupervisory\b|\bfinancial\s+(?:authority|ombuds\w*|conduct)\b|\bsmall[\s-]+claims\b|\b(?:a|the|to|in)\s+court\b|\blawyers?\b|\blegal\s+counsel\b|\battorney\b|\bchargebacks?\b|\bcard\s+dispute\b|\bmy\s+(?:legal\s+)?rights\b/i,
  /\b(?:take|taking|pursue|pursuing)\s+(?:this|the\s+matter|it)\s+further\b|\bpursue\s+(?:this|the\s+matter)\b|\bif\s+i\s+do\s+not\s+hear\s+back\b[^.]{0,80}\bi\s+will\b/i,
  /\bescalat\w*|\b(?:billing[\s-]+)?dispute[\s-]+(?:team|department|process|resolution)\b|\bwhether\s+further\b/i,
  // de
  /\bweitere[nrs]?\s+(?:rechtliche\s+)?(?:schritte|massnahmen|maßnahmen|vorgehen)\b|\brechtliche\s+schritte\b|\bkonsumentenschutz\b|\bverbraucherschutz\b|\bombuds(?:stelle|mann|frau)\b|\bschlichtungs(?:stelle|behörde)\b|\baufsichtsbehörde\b|\brechte\s+(?:\w+\s+)?vorbehalten\b|\bmir\s+(?:\w+\s+)?vorbehalten\b|\brückbuchung\b|\banwalt\b|\brechtsanwalt\b|\bvor\s+gericht\b|\bwenn\s+ich\s+(?:nichts|keine\s+antwort)\b[^.]{0,80}\bwerde\s+ich\b/i,
  /\beskalier\w*|\bstreit(?:beilegung|schlichtung)\w*/i,
  // fr
  /\bautres\s+démarches\b|\bdémarches\s+(?:ultérieures|supplémentaires)\b|\bsuites\s+(?:judiciaires|juridiques|à\s+donner)\b|\bprotection\s+des\s+consommateurs\b|\bmédiateur\b|\bautorité\s+de\s+surveillance\b|\bme\s+réserve\s+(?:le\s+droit|la\s+possibilité)\b|\bmes\s+droits\b|\brétrofacturation\b|\bavocat\b|\btribunal\b/i,
  /\bescalad\w*|\bservice\s+des\s+litiges\b|\bautres\s+mesures\b/i,
  // it
  /\bescalation\b|\bescalare\b|\bescalerò\b|\bufficio\s+(?:contestazioni|controversie)\b/i,
  /\bulteriori\s+(?:azioni|passi|misure|iniziative|passaggi)\b|\btutela\s+dei\s+consumatori\b|\bmediatore\b|\bautorità\s+di\s+vigilanza\b|\bmi\s+riservo\b|\bi\s+miei\s+diritti\b|\bstorno\b|\bavvocato\b|\btribunale\b/i,
];

/**
 * Money has three roles and a draft keeps them apart: requested (a refund or
 * compensation the person asks for), paid (what they paid), owed (what a
 * document says they must pay). Live, 6 Dec: "the outstanding amount totals
 * USD 640.17" for a refund REQUESTED. A draft that calls an amount outstanding,
 * owed or due is refused unless the person's own words use that word next to
 * that kind of amount.
 */
const CURRENCY = "(?:CHF|Fr\\.|SFr\\.|USD|EUR|US\\$|\\$|€|£|Franken|francs?|Euros?|Dollars?)";
const MONEY = new RegExp(`${CURRENCY}\\s?\\d[\\d'’.,]*|\\d[\\d'’.,\\s]*\\s?${CURRENCY}`, "giu");
const OWED_WORD =
  /\b(?:outstanding|owed|owing|balance|due(?!\s+(?:to|date|on|by)\b))\b|\b(?:ausstehend\w*|geschuldet\w*|restbetrag|offen\w*\s+betrag)\b|\brestant\s+dû(?!\p{L})|\bsolde\b|\bdovut[oaie]\b|\bsaldo\b/giu;
const NEAR = 60;

function owedAmounts(text: string): ToneProblem[] {
  const found: ToneProblem[] = [];
  const words = [...text.matchAll(OWED_WORD)];
  for (const money of text.matchAll(MONEY)) {
    const at = money.index!;
    for (const w of words) {
      const wAt = w.index!;
      const gap = wAt >= at + money[0].length ? wAt - (at + money[0].length) : at - (wAt + w[0].length);
      if (gap <= NEAR) found.push({ kind: "amount", found: `${w[0]} … ${money[0].trim()}` });
    }
  }
  return found;
}

export type LetterTo = "company" | "authority" | "person";

export interface ToneProblem {
  kind: "escalation" | "accusation" | "threat" | "hint" | "amount";
  /** The words found, for the model to rewrite. */
  found: string;
}

/** A body that names an authority (en/de/fr/it): court, office, authority, ombudsman's office, Gericht, Amt, Behörde … */
const AUTHORITY =
  /\b(?:courts?|tribunals?|office|authority|authorities|ombudsman'?s\s+office|registry|Gericht\w*|Bezirksgericht|Obergericht|Amt|Ämter|Behörde\w*|Schlichtungsbehörde|Steuerverwaltung|autorité|administration\s+fiscale|tribunale|ufficio|autorità|pretura)\b|\b[A-ZÄÖÜ][a-zäöü]+(?:amt|ämter|behörde)\b/i;
/** A company recipient: a legal form, a known provider, or a support or billing team. */
const COMPANY =
  /\b(?:AG|GmbH|SA|Sàrl|SàRL|S\.à\s?r\.l\.|Inc\.?|LLC|Ltd\.?|plc|S\.p\.A\.|Srl|SAGL|Sagl)(?=[\s,.;:)]|$)|\b(?:Google|Amazon|Apple|Microsoft|PayPal|Revolut|Swisscom|Sunrise|Salt|UBS|PostFinance)\b|\b(?:billing|customer|technical)\s+(?:support|team|department|service)\b|\bsupport\s+team\b|\bKundendienst\b|\bKundenservice\b|\bservice\s+client(?:s|èle)?\b|\bservizio\s+clienti\b/;

/**
 * Who a letter really goes to, for the hints: "authority" only when the model
 * says so AND the letter names an authority, and no company stands in its
 * address lines. Every other letter is held to a company letter's tone (live,
 * 7 Dec: a letter to Google sent as to:"person" skipped every hint).
 */
export function letterRecipient(to: LetterTo | undefined, body: string, title = ""): LetterTo {
  const address = [title, ...body.split("\n").filter((l) => l.trim()).slice(0, 4)].join("\n");
  if (COMPANY.test(address) && !AUTHORITY.test(address)) return "company";
  if (to === "authority" && AUTHORITY.test(`${title}\n${body}`)) return "authority";
  return "company";
}

/** The threats and accusations in `text`, except words the person's own texts use. */
export function toneProblems(
  text: string,
  options: { own?: readonly string[]; to?: LetterTo; title?: string; hints?: boolean } = {},
): ToneProblem[] {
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
  // An amount called owed, outstanding or due: only where the person's own words say so about an amount.
  const word = (found: string) => found.split(" … ")[0]!.toLowerCase();
  const ownOwed = new Set(owedAmounts(own).map((p) => word(p.found)));
  const seen = new Set<string>();
  for (const p of owedAmounts(text)) {
    const w = word(p.found);
    if (ownOwed.has(w) || seen.has(w)) continue;
    seen.add(w);
    found.push(p);
  }
  // Hints in every letter except one to a named authority; the person's own words do not excuse them.
  const company = letterRecipient(options.to, text, options.title) === "company";
  if (options.hints ?? company) {
    for (const pattern of HINTS) {
      const hit = pattern.exec(text);
      if (hit) found.push({ kind: "hint", found: hit[0] });
    }
  }
  if (company && options.hints !== false)
    for (const { pattern, unless } of COMPANY_RULES) {
      const hit = pattern.exec(text);
      if (hit && !(unless && unless.test(own))) found.push({ kind: "threat", found: hit[0] });
    }
  return found;
}

/** What the model is told when its text is not stored: one instruction, no apology. */
export function toneRewrite(problems: readonly ToneProblem[]): string {
  const words = [...new Set(problems.map((p) => `"${p.found}"`))].join(", ");
  const hinted = problems.some((p) => p.kind === "hint");
  const warned = problems.some((p) => p.kind !== "hint" && p.kind !== "amount");
  if (problems.every((p) => p.kind === "amount"))
    return `not stored: the text calls an amount ${words.replaceAll(" … ", " next to ")}. Say which role the amount has and use that word: requested (a refund or compensation the person asks for), paid (what the person paid), or owed (what a document says the person must pay). A refund the person asks for is requested, never outstanding, owed or due.`;
  const why = hinted && !warned ? "which hints at further steps or rights" : warned && !hinted ? "which reads as a warning or an accusation" : "which reads as a warning, an accusation or a hint at further steps";
  return `not stored: the text contains ${words}, ${why}. Rewrite it: polite and factual, the facts, what the person asks, a reasonable date, and close with thanks and an offer of a call or a reply. Leave out every mention of further steps, rights, regulators, consumer protection, disputes or courts, and never accuse of breach, fraud, sanctions or bad faith. If escalation is worth considering, put it in your answer to the person as a separate next step, not in the letter.`;
}

const THANKS = /thank|\bdank|danke|merci|remerci|grazie|ringrazi/i;
/**
 * An explicit offer of a call by the person (round 4, item 2a): "contact me by
 * phone or email" is contact details, not an offer, and does not count.
 */
const CALL_OFFER =
  /\b(?:happy|glad|welcome|pleased)\b[^.]{0,40}\b(?:call|phone\s+call|(?:speak|talk|discuss)\w*\s+(?:\w+\s+){0,3}(?:by|on\s+the|over\s+the)\s+(?:tele)?phone|by\s+(?:tele)?phone)\b|\ba\s+(?:short|brief|quick)\s+(?:phone\s+)?call\b|\bcall\s+me\b|\bTelefonat\b|\btelefonisch\s+(?:zu\s+)?(?:besprechen|klären)|\bgerne?\b[^.]{0,40}\btelefonisch\b|\bAnruf\b|\brufen\s+Sie\s+mich\b|\bun\s+(?:bref\s+|court\s+)?appel\b|\bm'appeler\b|(?<![A-Za-zÀ-ÿ])échange\s+téléphonique|\bentretien\s+téléphonique|\buna\s+(?:breve\s+)?chiamata\b|\bchiamarmi\b|\btelefonata\b|\bsentirci\s+al\s+telefono\b/i;

/**
 * A company letter closes with thanks and an offer of a call (live, 7 Dec: "I
 * look forward to your prompt update" and nothing else). Checked in the last
 * 400 characters of the letter. Null when the closing is right.
 */
export function closingProblem(body: string, _lang?: string): string | null {
  const span = letterSpans(body).at(-1);
  const end = span ? span.end : body.length;
  const tail = body.slice(Math.max(0, end - 400), end);
  if (THANKS.test(tail) && CALL_OFFER.test(tail)) return null;
  return "not stored: close with thanks and an offer of a call. End the letter with a thank-you and an offer to talk by phone (for example: \"Thank you for your help. I am happy to discuss this by phone.\"), in the letter's language, then call draft_document again.";
}

/**
 * Every letter offers a call, except one to an authority that the letter shows
 * is one (round 4, item 13: a letter to the landlord sent as to:"person" had
 * thanks and no call offer). Landlords, property managers, employers and
 * private persons are held to it like a company.
 */
export function needsCallOffer(to: LetterTo | undefined, body: string, title = ""): boolean {
  return letterSpans(body).length > 0 && letterRecipient(to, body, title) !== "authority";
}

const GUIDE = /^\s*(?:#{1,6}\s|\d+[.)]\s|[-*]\s+(?:Step|Schritt|Étape|Passo)\b)|\b(?:How to|Step \d|Schritt \d|Étape \d|Passo \d|Tipp?s?:|Conseils?:|Consigli:)/im;

/**
 * One letter per draft_document (live, 7 Dec: a draft held two skeleton
 * letters and a guide around them). Null when the body is one letter, or no
 * letter at all (a contract, a submission).
 */
export function letterShapeProblem(body: string): string | null {
  const spans = letterSpans(body);
  if (spans.length === 0) return null;
  const outside = `${body.slice(0, spans[0]!.start)}\n${body.slice(spans.at(-1)!.end)}`;
  if (spans.length > 1 || GUIDE.test(outside))
    return "not stored: one letter per draft_document; put guidance in your answer. Store each letter on its own, and write any how-to (when to send, what to attach) in your answer to the person.";
  return null;
}

const ROLE_WORD =
  /\b(?:requested|asked|claimed|paid|collected|charged|billed|debited|owed|owing|due|disputed|contested|refund(?:ed)?\s+requested)\b|verlangt|gefordert|bezahlt|abgebucht|belastet|geschuldet|bestritten|beanstandet|demandé|réclamé|payé|prélevé|facturé|contesté|(?<!\p{L})dû(?!\p{L})|richiest|chiest|pagat|addebitat|dovut|contestat/iu;
/** A refund or a claim in the summary's words: allowed only where the person's own texts ask for one (item 11). */
const CLAIM_WORD =
  /\b(?:refund(?:ed|s)?|reimburs\w*|requested|claimed)\b|r(?:ü|ue)ckerstatt\w*|\berstattung|\bverlangt|\bgefordert|rembours\w*|\bdemandé|\bréclamé|rimbors\w*|\brichiest[oaie]/iu;
/** The person's own texts ask for money back or compensation. */
const OWN_CLAIM =
  /refund|reimburs|money\s+back|compensat|repay|pay\s+(?:me|us)\s+back|r(?:ü|ue)ckerstatt|erstatt|zur(?:ü|ue)ck(?:zahl|bezahl|erstatt|geben|fordern|verlang)|entschädig|rembours|indemni|rimbors|risarc|restitu/i;
const NESTED = /(?<!\p{L})(?:incl\.?|including|inkl\.?|davon|dont|y\s+compris|compris|di\s+cui|inclus[oaie]?)(?!\p{L})/iu;

/**
 * Amounts in the matter summary keep their roles apart (live, 7 Dec: "USD
 * 640.17 refund (incl. USD 343.53 collected 1 Dec)" mixed a requested refund
 * with a collected payment). Refused: one amount nested in another, an amount
 * on a line with no role word, and the owed-word check of a letter. The
 * person's own words excuse an owed word as they do in a draft.
 */
export function amountRoleProblems(summary: string, own: readonly string[] = []): ToneProblem[] {
  const found: ToneProblem[] = [];
  for (const line of summary.split("\n")) {
    const money = [...line.matchAll(MONEY)].map((m) => m[0].trim());
    if (money.length === 0) continue;
    if (money.length > 1 && NESTED.test(line)) found.push({ kind: "amount", found: line.trim() });
    else if (!ROLE_WORD.test(line)) found.push({ kind: "amount", found: money[0]! });
  }
  found.push(...toneProblems(summary, { own, hints: false }).filter((p) => p.kind === "amount"));
  // A refund nobody asked for (QA, 7 Dec: "Refund requested" for an invoice the person only disputes).
  if (own.length > 0 && !OWN_CLAIM.test(own.join("\n")))
    for (const line of summary.split("\n")) {
      const hit = CLAIM_WORD.exec(line);
      if (hit) found.push({ kind: "amount", found: hit[0] });
    }
  return found;
}

/** What the model is told when a summary's amounts are refused. */
export function amountRoleRewrite(): string {
  return 'summary not stored: one amount per role, each labelled with a role the person\'s own words state: requested (only a refund or compensation the person asks for), paid or collected (what was paid or taken), owed (what a document says the person must pay), disputed (an amount the person contests). One line per amount, e.g. "Refund requested: USD 640.17", "Collected 1 Dec: USD 343.53" or "Disputed: CHF 49.90 (invoice of 20 Nov 2026)"; never one amount inside another (incl., davon, dont, di cui), and never a refund the person did not ask for.';
}

/** The labelled amounts line of a summary (en/de/fr/it). */
const AMOUNTS_LABEL = /^\s*(?:Amounts|Beträge|Montants|Importi)\s*:/i;
const moneyValues = (text: string) =>
  new Set(
    [...text.matchAll(MONEY)]
      .map((m) => numberValue(m[0].replace(/[^\d'’.,\s]/g, "").trim().replace(/[.,]+$/, "")))
      .filter((v) => Number.isFinite(v)),
  );

/**
 * A summary of a matter whose own texts hold two or more amounts carries one
 * line that labels them (round 4, item 4: "USD 343.53 collected" stood only in
 * the deadline table). Each amount comes from the person's own texts; with
 * that line the summary may have 4 lines and 480 characters. Null when right.
 */
export function amountsLineProblem(summary: string, own: readonly string[]): string | null {
  const ownValues = moneyValues(own.join("\n"));
  if (ownValues.size < 2) return null;
  const lines = summary.split("\n").map((l) => l.trim()).filter(Boolean);
  const line = lines.find((l) => AMOUNTS_LABEL.test(l));
  if (!line)
    return `summary not stored: the person's texts hold ${ownValues.size} amounts. Add one line that labels them, each with a role the person's own words state, e.g. "Amounts: requested USD 640.17 · collected USD 343.53 (1 Dec 2026)" (Beträge: / Montants : / Importi:), then call update_matter again with the summary. With that line the summary may have up to 4 lines and 480 characters.`;
  if ([...moneyValues(line)].some((v) => !ownValues.has(v)))
    return "summary not stored: the amounts line holds an amount that is not in the person's texts. Use only amounts the person gave, then call update_matter again with the summary.";
  if (lines.length > 4 || summary.trim().length > 480)
    return "summary not stored: with the amounts line, at most 4 lines and 480 characters. Shorten the other lines, then call update_matter again with the summary.";
  return null;
}

/** The summary of an existing matter lacks the amounts line its texts call for (asked once, item 4). */
export function lacksAmountsLine(summary: string, own: readonly string[]): boolean {
  return !!summary.trim() && amountsLineProblem(summary, own) !== null && !summary.split("\n").some((l) => AMOUNTS_LABEL.test(l));
}
