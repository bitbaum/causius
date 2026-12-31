import { describe, expect, it } from "vitest";
import { takeReplies } from "./suggestions";

describe("raw suggestions become replies", () => {
  it("as the live answer wrote them (QA, 31 Dec 2026)", () => {
    const live = 'The letter is ready.\n\n**Suggested quick replies**\n\n["Send the invoice details"]\n["Explain the charge"]\n"Call me back"';
    expect(takeReplies(live)).toEqual({ text: "The letter is ready.", replies: ["Send the invoice details", "Explain the charge", "Call me back"] });
  });
  it.each([
    ['Ready.\n\n["Yes", "No"]\n\nWrite to me any time.', "Ready.\n\nWrite to me any time.", ["Yes", "No"]],
    ['Ready.\n- ["Yes"]\n- ["No"]', "Ready.", ["Yes", "No"]],
    ['Ready.\n\n[\n  "Yes",\n  "No"\n]', "Ready.", ["Yes", "No"]],
    ['Ready.\n\n```json\n["Yes", "No"]\n```', "Ready.", ["Yes", "No"]],
    ["Fertig.\n\nVorgeschlagene Antworten:\n[„Ja, senden“, „Nein“]", "Fertig.", ["Ja, senden", "Nein"]],
    ["Ready.\n\n['Yes', 'I don't know']", "Ready.", ["Yes", "I don't know"]],
    ['Ready.\n\nSuggested replies:\n- "Yes"\n- "No"', "Ready.", ["Yes", "No"]],
    ['Ready.\n\n["Again"]\n\n```quick_replies\n["Yes", "No"]\n```', "Ready.", ["Yes", "No", "Again"]],
  ])("%j", (answer, text, replies) => expect(takeReplies(answer)).toEqual({ text, replies }));

  it.each([
    "The rule is in Art. 102 OR [1].\n\n[1]",
    'They wrote:\n\n"We refer to our invoice."\n\nThat is all.',
    "Kind regards\n[Your name]\n[Your address]",
    "```json\n{\"a\": [\"b\"]}\n```",
  ])("leaves %j alone", (answer) => expect(takeReplies(answer)).toEqual({ text: answer, replies: [] }));
});
