import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { answerProblems, chipsLanguage, repairPrompt } from "./answer-check";
import { DraftView, rewriteChoices } from "../../components/matters/DraftView";
import { jurisdictionLabel, placeLabel } from "../jurisdictions";
import de from "../../messages/de.json";
import en from "../../messages/en.json";
import fr from "../../messages/fr.json";
import it_ from "../../messages/it.json";

const labels = { copy: "Copy", copied: "Copied", copyFailed: "x", download: "Download", loading: "Loading", loadFailed: "x" };
const base = { toolNames: ["draft_document"], sources: 0 };

describe("round 5 item 2: the suggested replies follow the page language", () => {
  it("English chips on a German page are a problem (QA, 17 Dec)", () => {
    const chips = ["I'm in Switzerland", "I want a refund", "I cancelled my plan", "Let me explain more"];
    expect(chipsLanguage(chips)).toBe("en");
    expect(answerProblems("Kurz.", { ...base, locale: "de", replies: chips })).toContain("chips");
    expect(repairPrompt(["chips"], { language: "German" })).toContain("German");
  });
  it("chips in the page language, or in the language the person typed, are fine", () => {
    const de_ = ["Ich bin in der Schweiz", "Ich möchte eine Rückerstattung", "Lass mich mehr erklären"];
    expect(chipsLanguage(de_)).toBe("de");
    expect(answerProblems("Kurz.", { ...base, locale: "de", replies: de_ })).not.toContain("chips");
    const en_ = ["I want a refund", "Let me explain more", "I cancelled my plan"];
    expect(answerProblems("Short.", { ...base, locale: "de", replies: en_, ownMessage: "I want my money back and I cancelled my plan, please help me" })).not.toContain("chips");
  });
  it("French and Italian chips are recognised too", () => {
    expect(chipsLanguage(["Je veux un remboursement", "Laisse-moi expliquer plus", "Je suis en Suisse"])).toBe("fr");
    expect(chipsLanguage(["Voglio un rimborso", "Lasciami spiegare di più", "Sono in Svizzera"])).toBe("it");
  });
  it("the jurisdiction label is in the page language", () => {
    expect(jurisdictionLabel("CH", "de")).toBe("Schweiz");
    expect(jurisdictionLabel("CH", "fr")).toBe("Suisse");
    expect(jurisdictionLabel("CH", "it")).toBe("Svizzera");
  });
  it("a place the model wrote in English is named in the page language, and one we do not know stays as written", () => {
    expect(placeLabel("SWITZERLAND", "de")).toBe("Schweiz");
    expect(placeLabel("Switzerland", "fr")).toBe("Suisse");
    expect(placeLabel("Switzerland", "it")).toBe("Svizzera");
    expect(placeLabel("Atlantis", "de")).toBe("Atlantis");
    expect(placeLabel(null, "de")).toBe("");
  });
});

describe("round 5 item 2: Rewrite in <language> sits beside every draft", () => {
  it.each([["en", en], ["de", de], ["fr", fr], ["it", it_]] as const)("%s has the label and the button renders beside the draft row", (locale, m) => {
    const label = (m as { Matter: { rewriteIn: string } }).Matter.rewriteIn;
    expect(label).toContain("{language}");
    const choices = rewriteChoices("Reply", locale, undefined, () => {}, () => label.replace("{language}", "X"));
    const html = renderToStaticMarkup(createElement(DraftView, { name: "Reply", url: "/d", labels, rewrite: { menuLabel: "Language", choices } }));
    expect(html).toContain(label.replace("{language}", "X"));
    // Shown while the draft is closed, right after its name, and not inside the menu of other languages.
    expect(html).toContain('aria-expanded="false"');
    const at = html.indexOf(label.replace("{language}", "X"));
    expect(at).toBeGreaterThan(html.indexOf("Reply"));
    expect(at).toBeLessThan(html.indexOf("<details"));
  });
});
