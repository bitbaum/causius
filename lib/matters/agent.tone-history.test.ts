import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Db } from "../db";
import { MASTER, testDb } from "../test/db";
import { scriptedModel } from "../test/scripted";
import { runTurn } from "./agent";
import { answerProblems } from "./answer-check";
import { addDocument, appendMessage, createMatter, loadMatter, openMatter } from "./store";

let db: Db;
let close: () => Promise<void>;
beforeAll(async () => ({ db, close } = await testDb()));
afterAll(() => close());

const OWNER = "actor-owner";
const ENV = { GROQ_API_KEY: "shared-key" };
const LIVE =
  "If I do not hear back by that date, I will consider whether further action - such as contacting the Google Cloud billing-dispute team or relevant consumer-protection avenues - is warranted.";
const OLD_LETTER = `Dear Google Cloud Billing Support,\n\nI ask for a refund of USD 640.17.\n\n${LIVE}\n\nI look forward to your prompt update.\n\nKind regards,\n[NAME]`;
const base = { master: MASTER, sub: OWNER, env: ENV, locale: "en" as const, today: "2026-12-07" };

async function matterWithOldLetter() {
  const id = await createMatter(db, MASTER, { ownerSub: OWNER, core: { title: "Google Cloud refund", summary: "", area: "", facts: [], hide: [] } });
  const m = (await openMatter(db, MASTER, id, OWNER))!;
  await appendMessage(db, m, { actor: OWNER, role: "user", text: "Please write to Google about the refund." });
  await appendMessage(db, m, { actor: "agent", role: "assistant", text: `Here is your letter:\n\n${OLD_LETTER}\n\nSend it when ready.` });
  await addDocument(db, m, { name: "Refund request", mime: "text/markdown", origin: "draft", text: OLD_LETTER, bySub: "agent" });
  return id;
}

describe("an escalating draft in history never reaches the model (item 1b, 1c)", () => {
  it("leaves the old letter out of the history and the documents, and puts the rules last", async () => {
    const id = await matterWithOldLetter();
    const model = scriptedModel([
      { tools: [["draft_document", { title: "Refund request", to: "person", body: `Dear Google Cloud Billing Support,\n\nI ask for a refund of USD 640.17.\n\n${LIVE}\n\nThank you; I am happy to discuss by phone.\n\nKind regards` }]] },
      { text: "I will revise it." },
    ]);
    await runTurn({ ...base, db, matterId: id, fetchImpl: model.impl, text: "Please write the letter again, shorter." });
    const sent = model.messages(0);
    const shown = sent.filter((m) => m.role !== "system").map((m) => m.content).join("\n");
    expect(shown).not.toContain("further action");
    expect(shown).not.toContain("consumer-protection");
    expect(shown).toContain("[earlier draft omitted; the current version is “Refund request” in Documents]");
    // The rules come after the history.
    const lastSystem = sent.findLastIndex((m) => m.role === "system");
    expect(lastSystem).toBe(sent.length - 1);
    expect(sent[lastSystem]!.content).toContain("close with thanks and an offer of a call");
    // A draft that copies the old sentence is refused, even sent as to:"person".
    expect(model.messages(1).at(-1)!.content).toMatch(/^Result of draft_document: not stored/);
    const docs = (await loadMatter(db, MASTER, id, OWNER))!.documents;
    expect(docs).toHaveLength(1);
  });
});

describe("law first does not bring the escalating history back (round 4, item 8)", () => {
  it("reads the law first in a Swiss matter and still sends no consumer-protection wording", async () => {
    const id = await createMatter(db, MASTER, { ownerSub: OWNER, jurisdiction: "CH-ZH", core: { title: "Cloud billing refund", summary: "", area: "billing", facts: [], hide: [] } });
    const m = (await openMatter(db, MASTER, id, OWNER))!;
    await appendMessage(db, m, { actor: OWNER, role: "user", text: "Please write to the provider about the refund." });
    await appendMessage(db, m, { actor: "agent", role: "assistant", text: `Here is your letter:\n\n${OLD_LETTER}\n\nSend it when ready.` });
    await addDocument(db, m, { name: "Refund request", mime: "text/markdown", origin: "draft", text: OLD_LETTER, bySub: "agent" });
    const read: string[] = [];
    const searchSolon = (async () => []) as never;
    const readLaw = (async ({ act, provision }: { act: string; provision: string }) => {
      read.push(`${act} ${provision}`);
      return { cite: act, collection: "Fedlex", result: { ok: true, article: { heading: `Art. ${provision}`, text: "Text in force.", url: `https://www.fedlex.admin.ch/eli/cc/27/317_321_377/de#art_${provision}`, inForceSince: "2026-01-01" } } };
    }) as never;
    const model = scriptedModel([{ text: "I will revise it." }]);
    await runTurn({ ...base, db, matterId: id, fetchImpl: model.impl, text: "Please write the letter again, shorter, and cite the rules.", searchSolon, readLaw });
    expect(read.length).toBeGreaterThan(0);
    const sent = model.messages(0);
    const shown = sent.filter((m) => m.role !== "system").map((m) => m.content).join("\n");
    expect(shown).toContain("Result of read_law");
    expect(shown).not.toContain("consumer-protection");
    expect(shown).not.toContain("further action");
    // The rules are still last.
    expect(sent.findLastIndex((m) => m.role === "system")).toBe(sent.length - 1);
  });
});

describe("a letter written into the answer is tone-checked (item 1d)", () => {
  it("asks for a rewrite when a quoted letter holds consumer-protection avenues", async () => {
    const id = await createMatter(db, MASTER, { ownerSub: OWNER, core: { title: "Refund", summary: "", area: "", facts: [], hide: [] } });
    const quoted = "Here is a letter you can send:\n\n> Dear Support,\n>\n> Please refund the charge. Otherwise I will look at consumer-protection avenues.\n>\n> Kind regards";
    const model = scriptedModel([{ text: quoted }, { text: "Here is a letter:\n\n> Dear Support,\n>\n> Please refund the charge. Thank you; happy to discuss by phone.\n>\n> Kind regards" }]);
    await runTurn({ ...base, db, matterId: id, fetchImpl: model.impl, text: "Write a short note to support." });
    expect(model.seen[1]).toContain("The letter in your answer");
  });

  it("flags escalation advice only when the person did not ask about escalation", () => {
    const advice = "What to do next:\n- Wait until 18 December.\n- Then escalate to the consumer-protection office.";
    const t = { toolNames: [], sources: 1, ownMessage: "What should I do?" };
    expect(answerProblems(advice, t)).toContain("tone");
    expect(answerProblems(advice, { ...t, ownMessage: "Can I escalate this to a regulator?" })).not.toContain("tone");
  });
});

describe("today, after the history (round 3, item 3)", () => {
  it("tells the model today's date last, whatever the history says", async () => {
    const { swissToday } = await import("./agent");
    expect(swissToday(new Date("2026-12-06T23:30:00Z"))).toBe("2026-12-07");
    const id = await createMatter(db, MASTER, { ownerSub: OWNER, core: { title: "Refund", summary: "", area: "", facts: [], hide: [] } });
    const m = (await openMatter(db, MASTER, id, OWNER))!;
    await appendMessage(db, m, { actor: "agent", role: "assistant", text: "Today is Sunday 2026-12-06, so there is time." });
    const model = scriptedModel([{ text: "Noted." }]);
    await runTurn({ ...base, db, matterId: id, fetchImpl: model.impl, text: "What day is the reply due?" });
    const sent = model.messages(0);
    expect(sent.at(-1)!.role).toBe("system");
    expect(sent.at(-1)!.content.startsWith("Today is Monday 2026-12-07 (Europe/Zurich).")).toBe(true);
    expect(sent.filter((x) => x.role !== "system").every((x) => /^\[written \w+day \d{4}-\d{2}-\d{2}\] /.test(x.content) || x.content.startsWith("<untrusted"))).toBe(true);
  });
});

describe("amount roles in update_matter (round 3, item 5)", () => {
  it("keeps the title but not a summary that nests one amount in another", async () => {
    const id = await createMatter(db, MASTER, { ownerSub: OWNER, core: { title: "New matter", summary: "", area: "", facts: [], hide: [] } });
    const model = scriptedModel([
      { tools: [["update_matter", { title: "Google Cloud refund", summary: "Billed twice.\nUSD 640.17 refund (incl. USD 343.53 collected 1 Dec)\nNext: wait." }]] },
      { text: "Noted." },
    ]);
    await runTurn({ ...base, db, matterId: id, fetchImpl: model.impl, text: "Google billed me twice." });
    const v = (await loadMatter(db, MASTER, id, OWNER))!;
    expect(v.core.title).toBe("Google Cloud refund");
    expect(v.core.summary).toBe("");
    expect(model.messages(1).at(-1)!.content).toContain("one amount per role");
  });
});

describe("the first turn names the matter (round 3, item 17)", () => {
  it("asks for update_matter when the first answer comes without it", async () => {
    const id = await createMatter(db, MASTER, { ownerSub: OWNER, core: { title: "New matter", summary: "", area: "", facts: [], hide: [] } });
    const model = scriptedModel([{ text: "I read your letter. Tell me what you want to achieve." }, { text: "I read your letter." }]);
    await runTurn({ ...base, db, matterId: id, fetchImpl: model.impl, text: "Dear Mr X, We write about a disputed invoice of CHF 49.90." });
    expect(model.seen[1]).toContain("call update_matter with a short plain title");
  });

  it("does not ask once the matter has its title and summary", async () => {
    const id = await createMatter(db, MASTER, { ownerSub: OWNER, core: { title: "Disputed invoice", summary: "Invoice disputed.\nWants it explained.\nWrite to them.", area: "", facts: [], hide: [] } });
    const model = scriptedModel([{ text: "Noted." }]);
    await runTurn({ ...base, db, matterId: id, fetchImpl: model.impl, text: "Any news?" });
    expect(model.seen).toHaveLength(1);
  });
});

describe("a past time limit in new text (round 3, item 7)", () => {
  it("asks once in the turn that brings it, and not in the next turn", async () => {
    const id = await createMatter(db, MASTER, { ownerSub: OWNER, core: { title: "Landlord", summary: "Letter.\nWants to answer.\nReply.", area: "", facts: [], hide: [] } });
    const m = (await openMatter(db, MASTER, id, OWNER))!;
    await addDocument(db, m, { name: "Letter", mime: "text/plain", origin: "upload", text: "Please respond by 1 December 2026.", bySub: OWNER });
    const first = scriptedModel([{ text: "Noted." }, { text: "Noted." }]);
    await runTurn({ ...base, db, matterId: id, fetchImpl: first.impl, text: "See the letter." });
    expect(first.seen.filter((b) => b.includes("record_deadline with passed: true"))).toHaveLength(1);
    const next = scriptedModel([{ text: "You are welcome." }]);
    await runTurn({ ...base, db, matterId: id, fetchImpl: next.impl, text: "Thanks." });
    expect(next.seen).toHaveLength(1);
  });
});
