import { describe, expect, it } from "vitest";
import { ungroundedCitations, provisionsRead } from "./draft-grounding";

describe("draft grounding", () => {
  it("refuses a citation that was not read this turn", () => {
    expect(ungroundedCitations("Gemäss Art. 97 OR haften Sie.", [])).toEqual(["Art. 97 OR"]);
  });

  it("accepts a citation read with read_law", () => {
    const read = [{ act: "OR", provision: "97", text: "" }];
    expect(ungroundedCitations("Gemäss Art. 97 OR haften Sie.", read)).toEqual([]);
  });

  it("accepts a citation read through its SR number or found by search_law", () => {
    expect(ungroundedCitations("Art. 97 OR (SR 220)", [{ act: "220", provision: "97", text: "" }])).toEqual([]);
    expect(ungroundedCitations("Art. 259a OR", [{ act: "", provision: "", text: "Art. 259a Rechte des Mieters" }])).toEqual([]);
  });

  it("does not accept another article of the same act", () => {
    expect(ungroundedCitations("Art. 98 OR", [{ act: "OR", provision: "97", text: "" }])).toEqual(["Art. 98 OR"]);
  });

  it("finds paragraph, collection and French/Italian forms", () => {
    expect(ungroundedCitations("§ 140 StG und Art. 41 CO und art. 2043 CC", [])).toEqual(["Art. 41 CO", "Art. 2043 CC", "§ 140 StG"]);
    expect(ungroundedCitations("siehe SR 220", [])).toEqual(["SR 220"]);
    expect(ungroundedCitations("siehe SR 220", [{ act: "220", provision: "1", text: "" }])).toEqual([]);
  });

  it("leaves a draft without citations alone", () => {
    expect(ungroundedCitations("Sehr geehrte Damen und Herren, ich bitte um Rückerstattung.", [])).toEqual([]);
  });

  it("collects what read_law and search_law returned", () => {
    expect(provisionsRead({ act: "or", provision: "270b", text: "Art. 270b" })).toMatchObject({ act: "OR", provision: "270B" });
  });
});
