import { describe, expect, it } from "vitest";
import de from "../messages/de.json";
import en from "../messages/en.json";
import fr from "../messages/fr.json";
import it_ from "../messages/it.json";

/**
 * What the product says about itself and about providers, held as rules
 * (direction of 2026-12-06). Words are checked in every language, because a
 * translation is where a careful sentence turns into a claim.
 */
type Tree = { [key: string]: string | Tree };
const LOCALES: Record<string, Tree> = { en, de, fr, it: it_ };

function flat(tree: Tree, prefix = ""): [string, string][] {
  return Object.entries(tree).flatMap(([k, v]) => (typeof v === "string" ? [[prefix + k, v] as [string, string]] : flat(v, `${prefix}${k}.`)));
}
const at = (tree: Tree, path: string) => path.split(".").reduce<string | Tree | undefined>((o, k) => (o && typeof o !== "string" ? o[k] : undefined), tree);

describe("every language has the same messages", () => {
  const keys = (t: Tree) => flat(t).map(([k]) => k).sort();
  it.each(["de", "fr", "it"])("%s matches en", (locale) => {
    expect(keys(LOCALES[locale]!)).toEqual(keys(en));
  });
});

describe("the two credential badges", () => {
  it.each(Object.keys(LOCALES))("%s has both, and they differ", (locale) => {
    const checked = at(LOCALES[locale]!, "Credentials.badge.checked");
    const stated = at(LOCALES[locale]!, "Credentials.badge.stated");
    expect(typeof checked === "string" && checked.length > 0).toBe(true);
    expect(typeof stated === "string" && stated.length > 0).toBe(true);
    expect(checked).not.toBe(stated);
  });

  it("are worded as decided, in English", () => {
    expect(at(en, "Credentials.badge.checked")).toBe("Checked against the register");
    expect(at(en, "Credentials.badge.stated")).toBe("As stated by the provider");
  });

  it("never call a provider licensed: the kind is a plain word, and a lawyer is checked or as stated", () => {
    for (const ns of ["Professions", "Credentials", "Helpers", "Helper", "Home", "Footer", "Case", "Capabilities", "MatterHelpers"]) {
      for (const [key, value] of flat(en[ns as keyof typeof en] as Tree)) expect(value, `${ns}.${key}`).not.toMatch(/licen[sc]ed/i);
    }
    const vouching = /licen[sc]ed|zugelassen|inscrit|abilitat/i;
    for (const [locale, tree] of Object.entries(LOCALES)) {
      for (const path of ["Professions.kinds.lawyer.name", "Professions.label.lawyerStated", "Credentials.badge.stated"]) {
        expect(at(tree, path), `${locale} ${path}`).not.toMatch(vouching);
      }
    }
    expect(at(en, "Professions.label.lawyerChecked")).toBe("Lawyer · checked against the register");
    expect(at(en, "Professions.label.lawyerStated")).toBe("Lawyer · as stated by the provider");
  });
});

describe("what Causius says about itself", () => {
  const all = Object.entries(LOCALES).flatMap(([locale, tree]) => flat(tree).map(([k, v]) => [`${locale} ${k}`, v] as const));

  it("is never called certified, accredited, approved or compliant", () => {
    const claim = /\b(certified|accredited|approved|compliant|zertifiziert|akkreditiert|certifié|accrédité|agréé|certificat[oa]|accreditat[oa])\b/i;
    // The one line that says the opposite (components/site/ComplianceNotice.tsx).
    const denial = /^\w+ Compliance\.notYet$/;
    for (const [key, value] of all) if (!denial.test(key)) expect(value, key).not.toMatch(claim);
    expect(at(en, "Compliance.notYet")).toMatch(/^Not yet compliant: /);
  });

  it("says its own output is legal information, not legal advice", () => {
    expect(at(en, "Footer.disclaimer")).toMatch(/legal information, not legal advice/);
    expect(at(en, "Platform.principles.honest.body")).toMatch(/legal information, not legal advice/);
  });

  it("states its scope in the agreed words, without 'only' and without another country", () => {
    const scope = "Set up for Switzerland and Liechtenstein today; built to be jurisdiction-aware, with each matter recording its jurisdiction.";
    expect(at(en, "Home.where.scope")).toBe(scope);
    expect(at(en, "Platform.why.scope")).toBe(scope);
    for (const locale of Object.keys(LOCALES)) {
      for (const path of ["Home.where.scope", "Platform.why.scope"]) {
        expect(at(LOCALES[locale]!, path), `${locale} ${path}`).not.toMatch(/\b(only|nur|seulement|uniquement|solo|soltanto)\b/i);
      }
    }
  });

  it("does not say an unregistered provider represents anyone in court", () => {
    expect(at(en, "Professions.kinds.assistant.does")).toMatch(/Does not represent you in court/);
    expect(at(en, "Credentials.noCourt")).toMatch(/lawyer checked against the register/);
    expect(at(en, "Home.help.lawyer")).toMatch(/Representation in court goes to lawyers checked against the register/);
    expect(at(en, "Helpers.rules.court.body")).toMatch(/Representing you in court is for lawyers entered in the register/);
  });

  it("does not mention anonymity networks or prescription-free drugs", () => {
    for (const [key, value] of all) expect(value, key).not.toMatch(/\bTor\b|without a prescription|ohne Rezept|sans ordonnance|senza ricetta/);
  });
});
