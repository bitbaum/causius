import { describe, expect, it } from "vitest";
import { admitsNoSource, answerLanguage, answerProblems, draftLanguageProblem, draftLanguageRewrite, repairPrompt, withoutNarration } from "./answer-check";

const TOOLS = ["web_search", "read_page", "record_deadline", "update_matter", "draft_document"];
const none = { toolNames: TOOLS, sources: 0 };

describe("answer check", () => {
  it("catches the answer the live site gave: calls written out, law with no source", () => {
    // The shape observed on 2026-10-22, shortened.
    const text = [
      "**Legal basis**",
      "* **Obligationenrecht (OR) Art. 269a** – allows a rent increase …",
      "```commentary",
      'update_matter("Rent increase contest – Zürich", "Tenancy law", "CH-ZH")',
      'record_deadline("31 Oct 2026", "30 days from receipt")',
      "```",
    ].join("\n");
    expect(answerProblems(text, none)).toEqual(["narrated", "unsourced"]);
  });

  it("catches an answer that is only the note of a call", () => {
    expect(answerProblems("(called note_fact)", none)).toEqual(["narrated"]);
    expect(answerProblems("(called web_search, read_page)", none)).toEqual(["narrated"]);
  });

  it("catches calls written as JSON, as one model did on 2026-10-22", () => {
    const text = '**Matter update**\n```json\n{ "action": "update_matter", "title": "Einsprache" }\n```';
    expect(answerProblems(text, none)).toEqual(["narrated"]);
    expect(answerProblems('I used "web_search" earlier.', none)).toEqual([]);
  });

  it("catches a TOOL line left in the answer", () => {
    expect(answerProblems('TOOL: web_search\nARGS: {"query":"x"}', none)).toContain("narrated");
  });

  it("recognises how law is cited in Switzerland and Liechtenstein", () => {
    for (const s of ["Art. 270b OR", "Artikel 9 ZGB", "OR 270", "SR 220", "§ 12", "Art. 80 SchKG", "LGBl. 1926 Nr. 4", "art. 271 CO"])
      expect(answerProblems(`Under ${s} you may object.`, none), s).toEqual(["unsourced"]);
  });

  it("lets a sourced answer through, and one that states no law", () => {
    expect(answerProblems("Under Art. 270b OR you have 30 days [1].", { ...none, sources: 1 })).toEqual([]);
    expect(answerProblems("Send me the notice and the lease, and I will check the deadline.", none)).toEqual([]);
  });

  it("does not mistake prose about searching for a narrated call", () => {
    expect(answerProblems("I will search the web for the cantonal rules.", none)).toEqual([]);
  });

  it("catches a deadline given but not recorded", () => {
    const text = "## Your deadline: **4 November 2026**\nThe 30 days run from service.";
    expect(answerProblems(text, { ...none, deadlines: 0 })).toEqual(["unrecorded"]);
    expect(answerProblems("Die Frist läuft am 04.11.2026 ab.", { ...none, deadlines: 0 })).toEqual(["unrecorded"]);
    expect(answerProblems(text, { ...none, deadlines: 1 })).toEqual([]);
    // A date with no deadline in sight is not a deadline.
    expect(answerProblems("The assessment is dated 2 October 2026.", { ...none, deadlines: 0 })).toEqual([]);
  });

  it("is date-based: a stated date with no deadline item is unrecorded, a recorded one is not", () => {
    const base = { ...none, today: "2026-12-06", recorded: [] as string[], stated: ["2026-12-11"] };
    expect(answerProblems("Noted.", base)).toEqual(["unrecorded"]);
    expect(answerProblems("Noted.", { ...base, recorded: ["2026-12-11"] })).toEqual([]);
    // Another deadline on another day does not cover it.
    expect(answerProblems("Noted.", { ...base, recorded: ["2026-12-20"] })).toEqual(["unrecorded"]);
    // A date that has passed is a note, not a missing deadline.
    expect(answerProblems("Noted.", { ...base, stated: ["2026-12-03"] })).toEqual([]);
    expect(repairPrompt(["unrecorded"], undefined, ["2026-12-11"])).toContain("A stated date 2026-12-11 is not recorded as a deadline");
  });

  it("strips the narration an answer still carries after its correction", () => {
    expect(withoutNarration("(called note_fact)", TOOLS)).toBe("");
    expect(withoutNarration('TOOL: note_fact\nARGS: {"fact":"x"}', TOOLS)).toBe("");
    const json = 'Your deadline is 4 November.\n```json\n{ "action": "update_matter" }\n```';
    expect(withoutNarration(json, TOOLS)).toBe("Your deadline is 4 November.");
    const code = 'Example:\n```json\n{ "amount": 1 }\n```';
    expect(withoutNarration(code, TOOLS)).toBe(code);
  });

  it("asks for each problem, plainly", () => {
    const p = repairPrompt(["narrated", "unsourced"]);
    expect(p).toMatch(/Call the tools now/);
    expect(p).toMatch(/web_search/);
    expect(repairPrompt(["unrecorded"])).toMatch(/record_deadline/);
  });
});

describe("the answer's language", () => {
  const de =
    "Ja, Sie können die Mietzinserhöhung anfechten. Die Frist beträgt 30 Tage, und sie beginnt mit dem Tag, an dem Ihnen die Mitteilung zugestellt worden ist. Die Schlichtungsbehörde ist für Ihre Wohnung zuständig, und die Anfechtung ist kostenlos. Sie müssen die Gründe nicht im Detail angeben, aber es ist hilfreich, wenn Sie die Unterlagen mit der Eingabe einreichen können.";
  const en =
    "Yes, you can contest the increase. The deadline is 30 days from the day the notice reached you, and the conciliation authority for your flat is the one to write to. It costs nothing to file, and you do not need to give detailed reasons, but it helps if you can attach the notice and your lease to the application you send.";

  it("tells a German answer from an English one, and leaves short or quoted text alone", () => {
    expect(answerLanguage(de)).toBe("de");
    expect(answerLanguage(en)).toBe("en");
    expect(answerLanguage("Ja, Sie können.")).toBeNull();
    expect(answerLanguage(`${en} «${de}»`)).toBe("en");
  });

  it("sends back an answer in another language than the reader's", () => {
    expect(answerProblems(`${de} [1]`, { ...none, sources: 1, locale: "en" })).toEqual(["language"]);
    expect(answerProblems(`${de} [1]`, { ...none, sources: 1, locale: "de" })).toEqual([]);
    expect(repairPrompt(["language"], { language: "English" })).toMatch(/Write it again in English/);
  });
});

describe("unresearched", () => {
  const base = { toolNames: ["draft_document"], sources: 0, canResearch: true };
  const plain = "You are entitled to a refund under the vendor's own terms, and you must ask for it in writing within the period the policy sets. ".repeat(3);

  it("flags a stored draft, a recorded deadline, or a long answer on what a party must do — with no source", () => {
    expect(answerProblems("Done.", { ...base, acted: true })).toContain("unresearched");
    expect(answerProblems(plain, base)).toContain("unresearched");
    expect(answerProblems("Das Unternehmen muss den Betrag zurückerstatten, sobald Sie die Kündigung schriftlich eingereicht haben. Ihr Anspruch auf Rückerstattung bleibt bestehen, solange die Frist läuft und die Bedingungen des Anbieters nichts anderes sagen, und Sie sollten alles schriftlich festhalten.".repeat(2), base)).toContain("unresearched");
  });

  it("does not flag a short answer, a source, or a turn where nothing can be researched", () => {
    expect(answerProblems("You must act soon.", base)).not.toContain("unresearched");
    expect(answerProblems(plain, { ...base, sources: 1 })).not.toContain("unresearched");
    expect(answerProblems(plain, { ...base, canResearch: false })).not.toContain("unresearched");
    expect(answerProblems("Hello, what happened?".repeat(20), base)).not.toContain("unresearched");
  });

  it("has a repair line that says what to read", () => {
    const line = repairPrompt(["unresearched"]);
    expect(line).toContain("read_law");
    expect(line).toContain("web_search");
    expect(line).toContain("read_page");
  });
});

describe("draft language", () => {
  const german = "Sehr geehrte Damen und Herren, ich bitte Sie, die Rechnung vom letzten Monat zu prüfen und mir die Gründe für den Betrag mitzuteilen. Die Zahlung ist nicht erfolgt, weil ich mit dem Vertrag nicht einverstanden bin und die Leistung nicht erhalten habe. Vielen Dank für Ihre Hilfe und freundliche Grüsse";
  const english = "Dear Sir or Madam, I would like to ask you to check the invoice of last month and to let me know the reasons for the amount. The payment was not made because I do not agree with the contract and the service was not received by me. Thank you for your help and kind regards to you and your team";

  it("refuses a German draft for an English reader, once, with a rewrite hint", () => {
    expect(draftLanguageProblem(german, { locale: "en" })).toBe("de");
    expect(draftLanguageRewrite("de", "English")).toContain("call draft_document again with language and a one-line reason");
  });

  it("accepts the reader's language, the language of the person's own message, or a named reason", () => {
    expect(draftLanguageProblem(english, { locale: "en" })).toBeNull();
    expect(draftLanguageProblem(german, { locale: "en", ownMessage: german })).toBeNull();
    expect(draftLanguageProblem(german, { locale: "en", language: "de", reason: "The recipient is a German-speaking authority" })).toBeNull();
    expect(draftLanguageProblem(german, { locale: "en", language: "de" })).toBe("de");
  });

  it("says nothing about a short draft or when no reader language is known", () => {
    expect(draftLanguageProblem("Guten Tag, bitte um Rückruf.", { locale: "en" })).toBeNull();
    expect(draftLanguageProblem(german, {})).toBeNull();
  });
});

describe("law for a Swiss matter (round 3, items 2 and 13)", () => {
  // The live answer (7 Dec): web sources only, no law read, and a statement that Swiss statute does not apply.
  const LIVE =
    "Google's billing terms govern this refund rather than Swiss statute, so this is not a regulated consumer-protection case. The provider must reconcile the charges under its own terms [1], and you are entitled to ask for an itemised statement of every charge on the account [1].";
  const ch = { toolNames: [], sources: 1, jurisdiction: "CH", canReadLaw: true, lawRead: false, ownMessage: "cite the rules you rely on" };

  it("asks for the law when the person asks for rules and only the web was read", () => {
    expect(answerProblems(LIVE, ch)).toContain("unresearched_law");
    expect(answerProblems(LIVE, { ...ch, ownMessage: "What now?" })).toContain("unresearched_law");
    expect(answerProblems("The refund follows the provider's process [1].", { ...ch, ownMessage: "Welche Rechtsgrundlage gilt?" })).toContain("unresearched_law");
  });

  it("is satisfied once the law was read, and does not ask it of a non-Swiss matter", () => {
    expect(answerProblems(LIVE, { ...ch, lawRead: true })).not.toContain("unresearched_law");
    expect(answerProblems(LIVE, { ...ch, jurisdiction: "DE" })).not.toContain("unresearched_law");
    expect(answerProblems(LIVE, { ...ch, jurisdiction: null })).not.toContain("unresearched_law");
    expect(answerProblems("Under OR Art. 62 a refund of money paid without a reason can be claimed [1].", { ...ch, lawRead: true })).toEqual([]);
  });

  it("calls an answer that states duties with sources but no [n] uncited", () => {
    const duties = "The provider must explain each charge and you are entitled to a refund of amounts billed in error. The terms say that disputes are handled by the billing team, and the provider is obliged to answer within a reasonable time. You should keep every invoice and the card statement.";
    expect(answerProblems(duties, { toolNames: [], sources: 2 })).toContain("uncited");
    expect(answerProblems(`${duties} [1]`, { toolNames: [], sources: 2 })).not.toContain("uncited");
  });

  it("knows an answer that admits it found no source", () => {
    expect(admitsNoSource("I could not locate a specific provision on this; based on general commercial practice, invoices are paid on time.")).toBe(true);
    expect(admitsNoSource("Ich konnte keine Bestimmung dazu finden.")).toBe(true);
    expect(admitsNoSource("Je n'ai pas trouvé de disposition précise.")).toBe(true);
    expect(admitsNoSource("Non ho trovato nessuna disposizione specifica.")).toBe(true);
    expect(admitsNoSource("Under OR Art. 97 the debtor is liable [1].")).toBe(false);
  });
});

describe("today (round 3, item 3)", () => {
  const t = { toolNames: [], sources: 0, today: "2026-12-07" };
  it("flags an answer that says today is another day", () => {
    expect(answerProblems("Today is Sunday 6 December 2026, so the reply is due in four days.", t)).toContain("today");
    expect(answerProblems("Heute ist Sonntag, der 6. Dezember 2026.", t)).toContain("today");
    expect(answerProblems("Aujourd'hui, dimanche 6 décembre 2026, rien ne presse.", t)).toContain("today");
    expect(answerProblems("Oggi è domenica.", t)).toContain("today");
  });
  it("leaves an answer that has today right", () => {
    expect(answerProblems("Today is Monday 7 December 2026.", t)).not.toContain("today");
    expect(answerProblems("Heute ist Montag.", t)).not.toContain("today");
    expect(answerProblems("Reply by Friday 11 December.", t)).not.toContain("today");
  });
  it("says what today is", () => {
    expect(repairPrompt(["today"], undefined, [], { today: "Monday 2026-12-07" })).toContain("Today is Monday 2026-12-07");
  });
});
