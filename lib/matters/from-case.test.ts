import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { parseCase } from "../case";
import type { Db } from "../db";
import { MASTER, testDb } from "../test/db";
import { matterFromCase } from "./from-case";
import { loadMatter, readCore, openMatter } from "./store";

let db: Db;
let close: () => Promise<void>;
beforeAll(async () => ({ db, close } = await testDb()));
afterAll(() => close());

const WORDS = { deadline: "Reply by", letter: "The letter", reply: "Draft reply" };

const quickCheck = parseCase({
  title: "Tax assessment 2025",
  jurisdiction: "Switzerland · Canton of Zürich",
  area: "Tax",
  summary: "The canton set taxable income at CHF 98'400.",
  deadline: "2026-11-04",
  deadlineQuote: "innert 30 Tagen nach Zustellung",
  consequence: "The assessment becomes final.",
  asks: [{ text: "Object in writing if you disagree.", evidence: [] }],
  texts: [{ lang: "de", text: "Sehr geehrte Frau Erika Muster, gegen diese Verfügung …" }],
  draftReply: { lang: "de", text: "Einsprache gegen die Veranlagung 2025" },
  redactions: [{ token: "[NAME-1]", value: "Erika Muster", kind: "NAME" }],
})!;

describe("a quick check brought into a matter", () => {
  it("carries the deadline with its quote, the letter, the draft, the place and the words to hide", async () => {
    const id = await matterFromCase(db, MASTER, { sub: "actor-a", accountName: "E. M.", data: quickCheck, words: WORDS });
    const view = (await loadMatter(db, MASTER, id, "actor-a", { raw: true }))!;
    expect(view.core.title).toBe("Tax assessment 2025");
    expect(view.jurisdiction).toBe("CH-ZH");
    expect(view.items).toMatchObject([{ kind: "deadline", due: "2026-11-04", label: "Reply by", quote: "innert 30 Tagen nach Zustellung" }]);
    expect(view.documents.map((d) => [d.name, d.origin])).toEqual(
      expect.arrayContaining([["The letter", "upload"], ["Draft reply", "draft"]]),
    );
    const core = await readCore(db, (await openMatter(db, MASTER, id, "actor-a"))!);
    expect(core.hide).toEqual(expect.arrayContaining(["Erika Muster", "E. M."]));
    expect(core.facts).toContain("The assessment becomes final.");
    expect(view.events.some((e) => e.kind === "step" && e.tool === "from_case")).toBe(true);
  });

  it("opens a matter from a check with no deadline and no place", async () => {
    const bare = parseCase({ title: "A letter", jurisdiction: "Germany · Freiburg" })!;
    const id = await matterFromCase(db, MASTER, { sub: "actor-b", data: bare, words: WORDS });
    const view = (await loadMatter(db, MASTER, id, "actor-b"))!;
    expect(view.jurisdiction).toBeNull();
    expect(view.items).toEqual([]);
    expect(view.documents).toEqual([]);
  });
});

describe("every date the letter sets (round 3, item 15)", () => {
  // QA letter A (7 Dec): a passed reply date and a future hearing.
  const LETTER_A = "Sehr geehrte Frau [NAME-1]\nPlease respond by 1 December 2026. A hearing is scheduled on 15 January 2027 at the conciliation authority.";
  const caseA = parseCase({
    title: "Lease termination",
    jurisdiction: "Switzerland · Canton of Zürich",
    deadline: "2026-12-01",
    deadlineQuote: "Please respond by 1 December 2026.",
    dates: [{ date: "2027-01-15", kind: "hearing", quote: "A hearing is scheduled on 15 January 2027" }],
    texts: [{ lang: "en", text: LETTER_A }],
  })!;
  const words = { ...WORDS, hearing: "Hearing", appointment: "Appointment" };

  it("records the passed reply date and the future hearing, and the list shows the hearing next", async () => {
    const id = await matterFromCase(db, MASTER, { sub: "actor-c", data: caseA, words, today: "2026-12-07" });
    const view = (await loadMatter(db, MASTER, id, "actor-c", { raw: true }))!;
    expect(view.items).toMatchObject([
      { kind: "deadline", due: "2026-12-01", passed: true },
      { kind: "deadline", due: "2027-01-15", label: "Hearing", quote: "A hearing is scheduled on 15 January 2027" },
    ]);
    const { listMatters } = await import("./store");
    expect((await listMatters(db, MASTER, "actor-c", "2026-12-07")).find((m) => m.id === id)!.nextDue).toMatchObject({ date: "2027-01-15" });
  });

  it("asks the agent to record the hearing when only the reply date is recorded", async () => {
    const { missingDates } = await import("./answer-check");
    const { statedDeadlineDates } = await import("../dates");
    expect(missingDates("Noted.", { recorded: ["2026-12-01"], stated: statedDeadlineDates(LETTER_A, "2026-12-07"), today: "2026-12-07" })).toEqual(["2027-01-15"]);
  });
});
