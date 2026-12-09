/**
 * The law as Solon holds it (https://solon.orangecat.ch/api/v1/law): the
 * publisher's text, kept as data, with the page it came from and the sha256 of
 * the bytes. Causius asks Solon first and the publisher second, so a provision
 * is read from a copy that can be checked against its publisher, and anything
 * Solon does not hold yet is still read from the publisher itself.
 *
 * Only the acts Solon holds and numbers the way their authority does: federal
 * acts by SR number, Liechtenstein's by LR number. A cantonal act is not asked
 * for here, because Causius names those by abbreviation and Solon, for now, by
 * number only; it is read from LexFind as before.
 */
import { articleId } from "./fedlex";
import type { LawLanguage, ReadArticle } from "./fedlex";
import { provisionAnchors } from "./lilex";

export const SOLON_URL = process.env.SOLON_URL ?? "https://solon.orangecat.ch";
const TIMEOUT_MS = 8_000;

export type SolonAuthority = "ch" | "li";

interface SolonAct {
  id: string;
  inForce: boolean;
}

interface SolonProvision {
  heading: string;
  text: string;
  inForceFrom: string;
  dateBasis?: string;
  sourceUrl: string | null;
  contentSha256: string;
}

const getJson = async (
  url: string,
  doFetch: typeof fetch,
): Promise<unknown | null> => {
  try {
    const response = await doFetch(url, {
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    return response.ok ? await response.json() : null;
  } catch {
    return null;
  }
};

/** Solon's paths for a provision as a person names it ("270b", "Art. 12", "§ 1096"), most likely first. */
export function solonPaths(
  authority: SolonAuthority,
  provision: string,
): string[] {
  if (authority === "ch") {
    const id = articleId(provision);
    return id ? [id] : [];
  }
  return provisionAnchors(provision).map((anchor) => anchor.replace(":", "_"));
}

/**
 * The page a person opens for a Fedlex copy: the file store's address names the
 * act (`.../eli/cc/1988/1776/<date>/de/html/...`), the page is the act in that
 * language, scrolled to the article. Other publishers' addresses are their pages.
 */
export function humanUrl(
  sourceUrl: string,
  lang: string,
  path: string,
): string {
  const act =
    /\/filestore\/fedlex\.data\.admin\.ch\/(eli\/cc\/[^/]+\/[^/]+)\/\d{8}\//.exec(
      sourceUrl,
    )?.[1];
  return act ? `https://www.fedlex.admin.ch/${act}/${lang}#${path}` : sourceUrl;
}

/** One provision from Solon, or null when Solon does not hold it (unknown act, not loaded, unreachable). */
export async function readFromSolon(input: {
  authority: SolonAuthority;
  /** The authority's number for the act: SR for the Confederation, LR for Liechtenstein. */
  number: string;
  provision: string;
  lang: LawLanguage;
  /** YYYY-MM-DD */
  day: string;
  fetchImpl?: typeof fetch;
  baseUrl?: string;
}): Promise<ReadArticle | null> {
  const doFetch = input.fetchImpl ?? fetch;
  const base = input.baseUrl ?? SOLON_URL;
  const paths = solonPaths(input.authority, input.provision);
  if (paths.length === 0) return null;
  const acts = (await getJson(
    `${base}/api/v1/law/acts?authority=${input.authority}&number=${encodeURIComponent(input.number)}`,
    doFetch,
  )) as { acts?: SolonAct[] } | null;
  const act = acts?.acts?.find((a) => a.inForce) ?? acts?.acts?.[0];
  if (!act) return null;
  for (const path of paths) {
    const found = (await getJson(
      `${base}/api/v1/law/provisions?act=${act.id}&path=${path}&lang=${input.lang}&on=${input.day}`,
      doFetch,
    )) as SolonProvision | null;
    if (!found?.text) continue;
    return {
      ok: true,
      article: {
        sha256: found.contentSha256,
        heading: found.heading,
        text: found.text,
        url: found.sourceUrl
          ? humanUrl(found.sourceUrl, input.lang, path)
          : `${base}/api/v1/law/acts?number=${input.number}`,
        // Where the publisher states no date the version is dated by the day Solon read it; say nothing rather than mislead.
        inForceSince: found.dateBasis === "retrieved" ? "" : found.inForceFrom,
      },
    };
  }
  return null;
}

export interface SolonHit {
  actId: string;
  authority: string;
  title: string | null;
  systematicNumber: string | null;
  path: string;
  heading: string;
  text: string;
  dateBasis: string;
  inForceFrom: string;
  sourceUrl: string | null;
  contentSha256: string;
}

/**
 * Provisions that bear on a question, from Solon's search over the text of the
 * law in force: `terms` are stems as the law words them (German, French or
 * Italian), `authorities` are Solon's keys ("ch", "gr", "li"). Null when Solon
 * cannot be reached, so the caller can say so instead of answering from memory.
 */
export interface SolonCoverageSummary {
  authoritiesWithText: number;
  totalActs: number;
  featured: { key: string; name: string; withText: number }[];
}

const FEATURED_KEYS = ["ch", "li", "uk", "eu", "de", "at", "ee", "lux"] as const;

/**
 * Maps a human jurisdiction string (e.g. "England & Wales", "Germany", "Switzerland")
 * to the live Solon authority keys that hold full statute text today.
 */
export function solonAuthoritiesForJurisdiction(jurisdiction: string | null | undefined): string[] {
  const j = (jurisdiction ?? "").toLowerCase();
  if (!j) return [];
  if (/\bswitzerland\b|\bschweiz\b|\bsuisse\b|\bsvizzera\b|\bch\b|\bzürich\b|\bzurich\b|\bgeneva\b|\bgenève\b|\bzug\b/.test(j)) {
    return ["ch"];
  }
  if (/\bliechtenstein\b|\bvaduz\b/.test(j)) return ["li"];
  if (/\bengland\b|\bwales\b|\bunited kingdom\b|\buk\b|\bbritish\b|\blondon\b/.test(j)) return ["uk"];
  if (/\bgermany\b|\bdeutschland\b|\ballemagne\b|\bgermania\b/.test(j)) return ["de", "eu"];
  if (/\baustria\b|\bösterreich\b|\bautriche\b/.test(j)) return ["at", "eu"];
  if (/\bestonia\b|\bestland\b|\bestonie\b/.test(j)) return ["ee", "eu"];
  if (/\bluxembourg\b|\bluxemburg\b/.test(j)) return ["lux", "eu"];
  if (/\bnew hampshire\b/.test(j)) return ["us-nh"];
  if (/\bwyoming\b/.test(j)) return ["us-wy"];
  if (/\beuropean union\b|\beu\b|\bfrance\b|\bitaly\b|\bitalien\b|\bnetherlands\b|\bireland\b|\bspain\b|\bpoland\b/.test(j)) {
    return ["eu"];
  }
  return [];
}

const LEGAL_STEMS: readonly { pattern: RegExp; stem: string }[] = [
  { pattern: /\b(contract|agreement|vertrag|contrat|contratto)\b/i, stem: "contract" },
  { pattern: /\b(payment|invoice|fee|milestone|zahlung|rechnung|paiement)\b/i, stem: "payment" },
  { pattern: /\b(delay|late|deadline|frist|verzug|retard)\b/i, stem: "delay" },
  { pattern: /\b(terminat\w*|cancel\w*|kündigung|résiliation)\b/i, stem: "termination" },
  { pattern: /\b(warranty|defect|mangel|garantie|défaut)\b/i, stem: "warranty" },
  { pattern: /\b(liability|damage|schaden|haftung|responsabilité)\b/i, stem: "liability" },
  { pattern: /\b(lease|rent|tenancy|miete|bail)\b/i, stem: "rent" },
  { pattern: /\b(employment|dismissal|salary|arbeit|lohn|travail)\b/i, stem: "employment" },
  { pattern: /\b(intellectual property|copyright|patent|ip\b|urheberrecht)\b/i, stem: "copyright" },
  { pattern: /\b(arbitration|mediation|settlement|vergleich|schieds)\b/i, stem: "arbitration" },
];

/** Extracts up to 4 concise search stems for Solon's live statute search. */
export function solonStatuteKeywords(text: string): string[] {
  const stems: string[] = [];
  for (const entry of LEGAL_STEMS) {
    if (entry.pattern.test(text)) stems.push(entry.stem);
    if (stems.length >= 4) break;
  }
  return stems.length > 0 ? stems : ["contract", "payment"];
}

/**
 * Live statute counts from Solon's `/api/v1/law/coverage` endpoint.
 * Returns null when unreachable so pages never invent numbers.
 */
export async function loadSolonCoverage(
  options: { fetchImpl?: typeof fetch; baseUrl?: string } = {},
): Promise<SolonCoverageSummary | null> {
  const base = options.baseUrl ?? SOLON_URL;
  const doFetch = options.fetchImpl ?? fetch;
  try {
    const response = await doFetch(`${base}/api/v1/law/coverage`, {
      signal: AbortSignal.timeout(TIMEOUT_MS),
      next: { revalidate: 3600 },
    } as RequestInit);
    if (!response.ok) return null;
    const data = (await response.json()) as {
      authorities?: { key: string; name: string; withText: number }[];
    };
    const list = (data.authorities ?? []).filter((a) => a.withText > 0);
    if (list.length === 0) return null;
    const totalActs = list.reduce((sum, a) => sum + a.withText, 0);
    const featured = FEATURED_KEYS.map((k) => list.find((a) => a.key === k)).filter(
      (a): a is { key: string; name: string; withText: number } => Boolean(a),
    );
    return {
      authoritiesWithText: list.length,
      totalActs,
      featured,
    };
  } catch {
    return null;
  }
}

export async function searchSolon(input: {
  terms: readonly string[];
  authorities: readonly string[];
  limit?: number;
  fetchImpl?: typeof fetch;
  baseUrl?: string;
}): Promise<SolonHit[] | null> {
  const base = input.baseUrl ?? SOLON_URL;
  const params = new URLSearchParams({
    terms: input.terms.join(","),
    authority: input.authorities.join(","),
    limit: String(input.limit ?? 8),
  });
  const found = (await getJson(`${base}/api/v1/law/search?${params}`, input.fetchImpl ?? fetch)) as {
    hits?: SolonHit[];
  } | null;
  return found?.hits ?? null;
}
