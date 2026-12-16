import { describe, expect, it } from "vitest";
import config from "../next.config";

describe("redirects", () => {
  it("sends the guessed quick-letter-check address to the quick check", async () => {
    expect(await config.redirects!()).toEqual(
      expect.arrayContaining([
        { source: "/:locale(de|en|fr|it)/quick-letter-check", destination: "/:locale/cases/new", permanent: true },
        { source: "/quick-letter-check", destination: "/cases/new", permanent: true },
      ]),
    );
  });
});
