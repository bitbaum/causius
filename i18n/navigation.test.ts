import { describe, expect, it } from "vitest";
import { languageHref } from "./navigation";

describe("the language switch (round 3, item 16)", () => {
  it("links the same page in the other language, on a matter page too", () => {
    expect(languageHref("/matters/0b5c2c3e", "de")).toBe("/de/matters/0b5c2c3e");
    expect(languageHref("/matters/0b5c2c3e", "en")).toBe("/en/matters/0b5c2c3e");
    expect(languageHref("/", "fr")).toBe("/fr");
  });
});
