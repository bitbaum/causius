import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import de from "../../messages/de.json";
import en from "../../messages/en.json";
import fr from "../../messages/fr.json";
import it_ from "../../messages/it.json";
import { TURN_POLL_MS } from "./poll";
import { TURN_STAGES } from "./agent";

/** Round 4, item 5: the list and the matter show the real stage of the work. */
describe("turn stages", () => {
  it("has a label for every stage in the list and in the matter, in four languages", () => {
    expect(TURN_STAGES).toEqual(["reading", "researching_law", "researching_web", "drafting", "checking"]);
    for (const messages of [en, de, fr, it_]) {
      for (const stage of TURN_STAGES) {
        expect((messages.Matters.turn as Record<string, string>)[stage]).toBeTruthy();
        expect((messages.Matter.working as Record<string, string>)[stage]).toBeTruthy();
      }
    }
    expect(en.Matters.turn.researching_law).toBe("Reading the law…");
    expect(en.Matters.turn.researching_web).toBe("Checking sources…");
  });

  it("is asked for every 2 seconds while a turn runs, in the list and the matter", () => {
    expect(TURN_POLL_MS).toBe(2000);
    for (const file of ["../../components/matters/MattersHome.tsx", "../../components/matters/MatterWorkspace.tsx"])
      expect(readFileSync(new URL(file, import.meta.url), "utf8")).toContain("TURN_POLL_MS");
  });
});
