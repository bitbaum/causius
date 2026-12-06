import { evaluate, typoCases } from "@bitbaum/searchkit";
import { applyQuery, parseQuery } from "listkit";
import { describe, expect, it } from "vitest";
import { COURT_QUERY, DIRECTORY, directoryState, searchHelpers } from "./directory";
import type { PublicHelper } from "./store";

const helper = (id: string, name: string, over: Partial<PublicHelper> = {}): PublicHelper => ({
  id,
  kind: "assistant",
  name,
  headline: "",
  bio: "",
  jurisdictions: ["CH"],
  areas: [],
  languages: ["de"],
  serviceUrl: null,
  credentials: [],
  attestations: [],
  ...over,
});

// Invented names, as every name in this repository must be.
const HELPERS = [
  helper("1", "Advocata Nord", { kind: "lawyer", jurisdictions: ["CH-ZH"], areas: ["tenancy"], languages: ["de", "en"] }),
  helper("2", "Paperwork Pia", { areas: ["migration"], languages: ["de", "ti"] }),
  helper("3", "Mietrecht Hilfe Bern", { jurisdictions: ["CH-BE"], areas: ["tenancy"] }),
  helper("4", "Conseil Lémanique", { kind: "lawyer", jurisdictions: ["CH-GE", "FR"], languages: ["fr"] }),
  helper("5", "Formular Fuchs", { kind: "ai", areas: ["social"] }),
];

describe("directory", () => {
  it("finds a helper through one slipped finger in any word of their name", async () => {
    const report = await evaluate(typoCases(HELPERS), (q) => searchHelpers(HELPERS, q).map((h) => h.id));
    expect(report.misses).toEqual([]);
    expect(report.zeroResults).toBe(0);
  });

  it("finds Lémanique typed without the accent", () => {
    expect(searchHelpers(HELPERS, "lemanique")[0]!.id).toBe("4");
  });

  it("filters by kind, country, language and area from the URL", () => {
    const q = (s: string) => applyQuery(HELPERS, DIRECTORY, parseQuery(new URLSearchParams(s), DIRECTORY)).rows.map((h) => h.id);
    expect(q("kind=lawyer")).toEqual(["1", "4"]);
    // A canton counts as its country; a cross-border lawyer is found under both.
    expect(q("place=CH&area=tenancy").sort()).toEqual(["1", "3"]);
    expect(q("place=FR")).toEqual(["4"]);
    expect(q("lang=ti")).toEqual(["2"]);
    // A value the UI cannot produce filters nothing rather than everything.
    expect(q("kind=wizard").length).toBe(HELPERS.length);
  });
});

describe("directoryState", () => {
  it("shows the calm line, not counters, until one helper is listed", () => {
    expect(directoryState([])).toBe("soon");
  });
  it("shows the directory once someone is listed", () => {
    expect(directoryState(HELPERS)).toBe("list");
  });
  it("says unavailable only when the directory could not be read", () => {
    expect(directoryState(null)).toBe("unavailable");
  });
});

describe("court representation routes to register-checked lawyers", () => {
  const cred = (badge: "checked" | "stated", kind: "bar_admission" | "law_degree" = "bar_admission") => ({ id: `${kind}-${badge}`, kind, jurisdiction: "CH-ZH", badge });
  const PROVIDERS = [
    helper("a", "Checked Lawyer", { kind: "lawyer", credentials: [cred("checked")] }),
    helper("b", "Stated Lawyer", { kind: "lawyer", credentials: [cred("stated")] }),
    helper("c", "Degree Holder", { credentials: [cred("stated", "law_degree")] }),
    helper("d", "No Credentials"),
    helper("e", "Checked Assistant", { kind: "assistant", credentials: [cred("checked"), cred("stated", "law_degree")] }),
  ];
  const run = (qs: string) => applyQuery(PROVIDERS, DIRECTORY, parseQuery(new URLSearchParams(qs), DIRECTORY)).rows.map((h) => h.id);

  it("shows everyone without the filter: anyone may list", () => {
    expect(run("").sort()).toEqual(["a", "b", "c", "d", "e"]);
  });

  it("narrows to providers whose bar admission is checked, whatever they call themselves", () => {
    expect(run(new URLSearchParams(COURT_QUERY).toString()).sort()).toEqual(["a", "e"]);
  });

  it("drops any other value of the filter rather than passing it through", () => {
    expect(run("court=stated").sort()).toEqual(["a", "b", "c", "d", "e"]);
  });

  it("puts the most register-checked credentials first", () => {
    expect(run("").slice(0, 2)).toEqual(["e", "a"].sort((x, y) => (x === "e" || x === "a" ? 0 : 1) - (y === "e" || y === "a" ? 0 : 1)));
    expect(run("").slice(2)).toEqual(["c", "d", "b"].sort((x, y) => PROVIDERS.find((p) => p.id === x)!.name.localeCompare(PROVIDERS.find((p) => p.id === y)!.name)));
  });
});
