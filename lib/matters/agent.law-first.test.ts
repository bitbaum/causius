import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Db } from "../db";
import { MASTER, testDb } from "../test/db";
import { runTurn } from "./agent";
import { isUsableSource, lawConcept, RESEARCH_LAW_NOW } from "./law-first";
import { appendMessage, createMatter, loadMatter, openMatter } from "./store";

/**
 * Dogfood round 4, item 1: a rules question in a Swiss matter reads the law
 * before any web search, on the server. Fresh scripted matters, no real model.
 */
let db: Db;
let close: () => Promise<void>;
beforeAll(async () => ({ db, close } = await testDb()));
afterAll(() => close());

const OWNER = "actor-owner";
const ENV = { GROQ_API_KEY: "shared-key" };
const TODAY = "2026-12-07";
const ASK = "Please write a fresh follow-up draft to Google for this matter, and cite the rules you rely on";

function scriptedModel(replies: Array<{ text?: string; tools?: Array<[string, unknown]> }>, order: string[] = []) {
  const seen: string[] = [];
  let n = 0;
  const impl: typeof fetch = async (_url, init) => {
    order.push("model");
    seen.push(String(init?.body ?? ""));
    const r = replies[Math.min(n++, replies.length - 1)]!;
    return Response.json({
      choices: [
        {
          message: {
            role: "assistant",
            content: r.text ?? "",
            tool_calls: r.tools?.map(([name, args], i) => ({ id: `c${n}_${i}`, type: "function", function: { name, arguments: JSON.stringify(args) } })),
          },
          finish_reason: r.tools ? "tool_calls" : "stop",
        },
      ],
    });
  };
  return { impl, seen };
}

const matter = (jurisdiction: string | null, title = "Cloud billing refund") =>
  createMatter(db, MASTER, {
    ownerSub: OWNER,
    jurisdiction,
    core: { title, summary: "A charge was collected.\nA refund is wanted.\nA follow-up.", area: "billing", facts: [], hide: [] },
  });
const view = async (id: string) => (await loadMatter(db, MASTER, id, OWNER))!;
const answer = async (id: string) => {
  const e = (await view(id)).events.filter((e) => e.kind === "message" && e.role === "assistant").at(-1)!;
  return e.kind === "message" ? e : null!;
};

const hits = [
  { title: "Google", url: "https://www.google.de/", snippet: "Search" },
  { title: "Resolve billing issues", url: "https://cloud.google.com/billing/docs/how-to/resolve-issues", snippet: "Billing help" },
];
function webStub() {
  const queries: string[] = [];
  const search = async (query: string) => {
    queries.push(query);
    return { status: "found", query, provider: "t", attempts: [], results: hits } as never;
  };
  return { search, queries };
}
const fedlex = (n: string) => `https://www.fedlex.admin.ch/eli/cc/27/317_321_377/de#art_${n}`;
function lawStubs(order: string[], up = true) {
  const terms: string[][] = [];
  const read: string[] = [];
  const searchSolon = async (q: { terms: readonly string[]; authorities: readonly string[] }) => {
    order.push("solon");
    terms.push([...q.terms]);
    if (!up) return null;
    return [
      {
        actId: "or", authority: "ch", title: "Obligationenrecht", systematicNumber: "220", path: "art_62", heading: "Art. 62",
        text: "Wer in ungerechtfertigter Weise aus dem Vermögen eines andern bereichert worden ist, hat die Bereicherung zurückzuerstatten.",
        dateBasis: "in_force", inForceFrom: "1912-01-01", sourceUrl: null, contentSha256: "a".repeat(64),
      },
    ];
  };
  const readLaw = async ({ act, provision }: { act: string; provision: string }) => {
    order.push("read_law");
    read.push(`${act} ${provision}`);
    if (!up) return { cite: `${act} (SR 220)`, collection: "Fedlex", result: { ok: false as const, reason: "unreachable" as const } };
    return {
      cite: `${act} (SR 220)`,
      collection: "Fedlex",
      result: { ok: true as const, article: { heading: `Art. ${provision}`, text: "Text in force.", url: fedlex(provision), inForceSince: "2026-01-01" } },
    };
  };
  // Only the two dependencies go into runTurn; `terms` and `provisions` are what the test looks at.
  return { deps: { searchSolon: searchSolon as never, readLaw: readLaw as never }, terms, provisions: read };
}

const sixSearches = Array.from({ length: 6 }, (_, i) => ["web_search", { query: `google billing refund ${i}` }] as [string, unknown]);

describe("law first in a Swiss matter", () => {
  it("reads the law before round 0 with concept terms, caps web_search at 3 per round, and stores the OR articles as sources", async () => {
    const id = await matter("CH-ZH");
    const order: string[] = [];
    const law = lawStubs(order);
    const web = webStub();
    const model = scriptedModel(
      [{ tools: sixSearches }, { text: "Here is the follow-up. Under OR Art. 62 [1] an unjust enrichment is returned, and Art. 97 [3] covers non-performance." }],
      order,
    );
    await runTurn({ db, master: MASTER, matterId: id, sub: OWNER, env: ENV, fetchImpl: model.impl, today: TODAY, locale: "en", text: ASK, search: web.search, ...law.deps });
    // The law was read before the model's first round.
    expect(order.indexOf("solon")).toBeGreaterThanOrEqual(0);
    expect(order.indexOf("solon")).toBeLessThan(order.indexOf("model"));
    expect(order.lastIndexOf("read_law")).toBeLessThan(order.indexOf("model"));
    expect(law.terms[0]).toEqual(expect.arrayContaining(["ungerechtfertigte Bereicherung", "Rückerstattung", "Vertrag Nichterfüllung"]));
    expect(law.terms.flat().join(" ")).not.toMatch(/google/i);
    expect(law.provisions).toEqual(["OR 62", "OR 63", "OR 67", "OR 97", "OR 1"]);
    // The model's first call already holds the law.
    expect(model.seen[0]).toContain("Result of read_law");
    // Six searches asked for in one round: three run.
    expect(web.queries).toHaveLength(3);
    const stored = await answer(id);
    const urls = [...(stored.sources ?? []), ...(stored.consulted ?? [])].map((s) => s.url);
    for (const n of ["62", "63", "67", "97", "1"]) expect(urls).toContain(fedlex(n));
    // A search engine's homepage is never a source.
    expect(urls).not.toContain("https://www.google.de/");
    const steps = (await view(id)).events.filter((e) => e.kind === "step").map((e) => e.kind === "step" && e.tool);
    expect(steps).toContain("search_law");
    expect(steps).toContain("read_law");
    expect(steps).not.toContain("unverified");
  });

  it("with the law unreachable: refuses web_search after 2 calls, and the answer is labelled with the rules to check", async () => {
    const id = await matter("CH-ZH");
    const order: string[] = [];
    const law = lawStubs(order, false);
    const web = webStub();
    const model = scriptedModel([
      { tools: [["web_search", { query: "google billing refund" }]] },
      { tools: [["web_search", { query: "google refund policy" }]] },
      { tools: [["web_search", { query: "google refund terms" }]] },
      { text: "Here is the follow-up letter for you to send." },
    ]);
    await runTurn({ db, master: MASTER, matterId: id, sub: OWNER, env: ENV, fetchImpl: model.impl, today: TODAY, locale: "en", text: ASK, search: web.search, ...law.deps });
    expect(law.terms).toHaveLength(1);
    expect(web.queries).toHaveLength(2);
    expect(model.seen[3]).toContain("read the law first with search_law/read_law");
    const stored = await answer(id);
    expect(stored.text).toContain("Rules to check (unverified): OR Art. 62 ff. (unjust enrichment), Art. 97 ff. (non-performance), Art. 1 ff. (formation of the contract)");
    const steps = (await view(id)).events.filter((e) => e.kind === "step").map((e) => e.kind === "step" && e.tool);
    expect(steps).toContain("unverified");
  });

  it("the rules block is written in the reader's language", async () => {
    const id = await matter("CH-ZH");
    const law = lawStubs([], false);
    const model = scriptedModel([{ text: "Hier ist der Entwurf für Ihre Antwort an das Unternehmen." }]);
    await runTurn({ db, master: MASTER, matterId: id, sub: OWNER, env: ENV, fetchImpl: model.impl, today: TODAY, locale: "de", text: "Bitte schreiben Sie einen Brief und nennen Sie die Gesetzesartikel.", search: webStub().search, ...law.deps });
    expect((await answer(id)).text).toContain("Zu prüfende Bestimmungen (nicht überprüft): OR Art. 62 ff.");
  });

  it("nudges the model at round 2 when the law tools are reachable but nothing was read", async () => {
    const id = await matter("CH-ZH");
    const order: string[] = [];
    const searchSolon = (async () => []) as never;
    const readLaw = (async ({ act, provision }: { act: string; provision: string }) => ({ cite: `${act}`, collection: "Fedlex", result: { ok: false, reason: "no_such_article" } })) as never;
    const model = scriptedModel([
      { tools: [["note_fact", { fact: "Charge collected." }]] },
      { tools: [["note_fact", { fact: "Refund asked." }]] },
      { text: "Here is the follow-up letter." },
    ], order);
    await runTurn({ db, master: MASTER, matterId: id, sub: OWNER, env: ENV, fetchImpl: model.impl, today: TODAY, locale: "en", text: ASK, search: webStub().search, searchSolon, readLaw });
    expect(model.seen[2]).toContain(RESEARCH_LAW_NOW);
    expect(model.seen[1]).not.toContain(RESEARCH_LAW_NOW);
  });

  it("reads the law first when the runner stored the message and passes no text (turns.ts)", async () => {
    const id = await matter("CH-ZH");
    const m = (await openMatter(db, MASTER, id, OWNER))!;
    await appendMessage(db, m, { actor: OWNER, role: "user", text: ASK });
    const order: string[] = [];
    const law = lawStubs(order);
    const model = scriptedModel([{ text: "Here is the follow-up. Under OR Art. 62 [1] an unjust enrichment is returned." }], order);
    await runTurn({ db, master: MASTER, matterId: id, sub: OWNER, env: ENV, fetchImpl: model.impl, today: TODAY, locale: "en", text: "", userMessageAppended: true, search: webStub().search, ...law.deps });
    expect(order.indexOf("solon")).toBeGreaterThanOrEqual(0);
    expect(order.indexOf("solon")).toBeLessThan(order.indexOf("model"));
  });

  it("does not read the law first in a matter outside Switzerland and Liechtenstein", async () => {
    for (const j of [null, "DE"]) {
      const id = await matter(j);
      const order: string[] = [];
      const law = lawStubs(order);
      const model = scriptedModel([{ text: "Here is a short answer." }], order);
      await runTurn({ db, master: MASTER, matterId: id, sub: OWNER, env: ENV, fetchImpl: model.impl, today: TODAY, locale: "en", text: ASK, search: webStub().search, ...law.deps });
      expect(order).not.toContain("solon");
      expect(order).not.toContain("read_law");
    }
  });
});

describe("lawConcept", () => {
  it("maps a billing matter to concepts, never to the vendor's name", () => {
    const c = lawConcept({ title: "Google Cloud overpayment", area: "billing" });
    expect(c.terms).toEqual(["ungerechtfertigte Bereicherung", "Rückerstattung", "Vertrag Nichterfüllung"]);
    expect(c.terms.join(" ")).not.toMatch(/google/i);
    expect(lawConcept({ title: "Rent increase", area: "tenancy" }).terms).toEqual(["Miete", "Kündigung"]);
    expect(lawConcept({ title: "Dismissal", area: "employment" }).terms).toEqual(["Arbeitsvertrag", "Kündigung"]);
    expect(lawConcept({ title: "Acme", area: "tax" }).terms).toEqual(["Steuer"]);
  });
});

describe("isUsableSource", () => {
  it("refuses homepages and search engine pages, keeps real pages", () => {
    expect(isUsableSource("https://www.google.de/")).toBe(false);
    expect(isUsableSource("https://www.google.com")).toBe(false);
    expect(isUsableSource("https://www.bing.com/search?q=refund")).toBe(false);
    expect(isUsableSource("https://duckduckgo.com/?q=refund")).toBe(false);
    expect(isUsableSource("https://example.org/search?q=refund")).toBe(false);
    expect(isUsableSource("not a url")).toBe(false);
    expect(isUsableSource("https://cloud.google.com/billing/docs/how-to/resolve-issues")).toBe(true);
    expect(isUsableSource("https://www.fedlex.admin.ch/eli/cc/27/317_321_377/de#art_62")).toBe(true);
  });
});
