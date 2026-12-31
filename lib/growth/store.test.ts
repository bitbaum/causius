import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { postProblems, problemsOf, type Prospect } from "@bitbaum/adminkit/growth";
import type { Db } from "../db";
import { testDb } from "../test/db";
import { addProspect, growth, NewEvent, NewProspect, record } from "./store";
import { draftFor, posts } from "./words";

const NOW = new Date("2027-01-04T09:00:00Z");
const day = (n: number) => new Date(NOW.getTime() + n * 86_400_000);
const typed = {
  segment: "sales", organisation: "Muster AG", region: "ZH", language: "de", role: "Leitung Recht", name: "", email: "",
  signal: "Erfundenes Beispiel", signalUrl: "https://example.org/muster", hook: "Auf Ihrer Seite steht, dass Sie Streitfälle selbst regeln.", ask: "Wie gehen Sie heute vor?",
};

describe("the pipeline", () => {
  let db: Db;
  let close: () => Promise<void>;
  beforeEach(async () => ({ db, close } = await testDb()));
  afterEach(() => close());

  it("shows a new organisation as due, waits after a message, and stops at an answer", async () => {
    const id = await addProspect(db, NewProspect.parse(typed));
    const subject = `prospect:${id}`;
    expect((await growth(db, "Owner", NOW)).due.map((v) => v.prospect.id)).toEqual([id]);
    await record(db, { subject, kind: "sent" }, "owner", NOW);
    expect((await growth(db, "Owner", day(1))).due).toEqual([]);
    expect((await growth(db, "Owner", day(5))).due[0].next).toMatchObject({ kind: "write", step: 1 });
    await record(db, { subject, kind: "replied" }, "owner", day(5));
    const { due, views } = await growth(db, "Owner", day(30));
    expect(due).toEqual([]);
    expect(views[0].state.stage).toBe("replied");
  });

  it("remembers which post went out", async () => {
    const [first] = posts();
    await record(db, { subject: `post:${first.id}`, kind: "posted" }, "owner", NOW);
    expect((await growth(db, null, NOW)).posts[0].postedAt).toBe(NOW.toISOString());
  });
});

describe("what may be written down", () => {
  it("needs a source on the web", () => {
    expect(NewProspect.safeParse({ ...typed, signalUrl: "" }).success).toBe(false);
    expect(NewProspect.safeParse({ ...typed, signalUrl: "javascript:alert(1)" }).success).toBe(false);
  });
  it("takes only known events, each on its own kind of subject", () => {
    expect(NewEvent.safeParse({ subject: "prospect:a", kind: "sent" }).success).toBe(true);
    for (const bad of [{ subject: "prospect:a", kind: "posted" }, { subject: "post:a", kind: "sent" }, { subject: "x:a", kind: "sent" }, { subject: "prospect:a", kind: "hacked" }])
      expect(NewEvent.safeParse(bad).success, JSON.stringify(bad)).toBe(false);
  });
});

describe("the drafts", () => {
  const prospect = (segment: string, language: string) => ({ ...typed, id: "p", segment, language, contact: { role: "x" }, signals: [], why: "", order: 0 }) as Prospect;
  const all = ["sales", "partners"].flatMap((s) => ["de", "en"].flatMap((l) => [0, 1, 2, 3].map((step) => [s, l, step] as const)));

  it.each(all)("%s %s, message %i passes the package's checks", (segment, language, step) => {
    const draft = draftFor(prospect(segment, language), step, "A. Muster", "Owner");
    expect(problemsOf(draft)).toEqual([]);
    expect(draft.body).not.toContain("ß");
  });

  it("is flagged until somebody signs it", () => {
    expect(problemsOf(draftFor(prospect("sales", "de"), 0, undefined, null))).toEqual(["unfilled-slot"]);
  });

  it("posts pass the package's checks", () => {
    for (const post of posts()) expect(postProblems(post), post.id).toEqual([]);
  });
});
