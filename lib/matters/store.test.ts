import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Db } from "../db";
import { matters, events, documents, items, participants } from "../db/schema";
import { MASTER, testDb } from "../test/db";
import {
  addDocument,
  addItem,
  appendMessage,
  createMatter,
  decideApproval,
  deleteMatter,
  fallbackTitle,
  listMatters,
  loadMatter,
  NotAllowed,
  openMatter,
  readDocument,
  requestApproval,
  updateCore,
  wordsToHide,
} from "./store";

let db: Db;
let close: () => Promise<void>;
beforeAll(async () => ({ db, close } = await testDb()));
afterAll(() => close());

const ALICE = "actor-alice";
const MALLORY = "actor-mallory";

async function newMatter(owner = ALICE) {
  return createMatter(db, MASTER, {
    ownerSub: owner,
    core: { title: "Erika Muster tax appeal", summary: "", area: "Tax", facts: [], hide: ["Erika Muster"] },
    jurisdiction: "CH-ZH",
  });
}

describe("access", () => {
  it("lets the owner in and keeps everyone else out", async () => {
    const id = await newMatter();
    expect(await openMatter(db, MASTER, id, ALICE)).toMatchObject({ id, role: "owner" });
    expect(await openMatter(db, MASTER, id, MALLORY)).toBeNull();
    expect(await loadMatter(db, MASTER, id, MALLORY)).toBeNull();
    expect((await listMatters(db, MASTER, MALLORY)).map((m) => m.id)).not.toContain(id);
  });

  it("refuses ids that are not uuids instead of querying with them", async () => {
    expect(await openMatter(db, MASTER, "' or 1=1 --", ALICE)).toBeNull();
  });

  it("lets only the owner decide an approval or delete the matter", async () => {
    const id = await newMatter();
    const m = (await openMatter(db, MASTER, id, ALICE))!;
    const approval = await requestApproval(db, m, { action: "send", summary: "Send the objection" });
    const asObserver = { ...m, role: "observer" as const };
    await expect(decideApproval(db, asObserver, approval, "approved", MALLORY)).rejects.toThrow(NotAllowed);
    await expect(deleteMatter(db, asObserver)).rejects.toThrow(NotAllowed);
    expect(await decideApproval(db, m, approval, "approved", ALICE)).toBe(true);
    // A decision is final.
    expect(await decideApproval(db, m, approval, "rejected", ALICE)).toBe(false);
  });
});

describe("encryption at rest", () => {
  it("stores no readable title, message, document or deadline", async () => {
    const id = await newMatter();
    const m = (await openMatter(db, MASTER, id, ALICE))!;
    await appendMessage(db, m, { actor: ALICE, role: "user", text: "My neighbour Hans Beispiel built a wall" });
    await addDocument(db, m, { name: "Einsprache.md", mime: "text/markdown", origin: "draft", text: "Sehr geehrte Damen und Herren", bySub: "agent" });
    await addItem(db, m, { kind: "deadline", due: "2026-11-02", label: "Objection due", quote: "innert 30 Tagen" });
    const raw = JSON.stringify([
      await db.select().from(matters),
      await db.select().from(events),
      await db.select().from(documents),
      await db.select().from(items),
      await db.select().from(participants),
    ]);
    for (const secret of ["Erika", "Muster", "tax appeal", "Hans Beispiel", "Einsprache", "Sehr geehrte", "innert", "Objection due"]) {
      expect(raw).not.toContain(secret);
    }
  });

  it("cannot be read with another master key", async () => {
    const id = await newMatter();
    await expect(openMatter(db, Buffer.alloc(32, 9), id, ALICE)).rejects.toThrow();
  });
});

describe("where a deadline comes from", () => {
  it("is kept sealed with the item: letter with a quote, user without, user for the person's own task", async () => {
    const id = await newMatter();
    const m = (await openMatter(db, MASTER, id, ALICE))!;
    await addItem(db, m, { kind: "deadline", due: "2026-11-02", label: "From the letter", quote: "innert 30 Tagen" });
    await addItem(db, m, { kind: "deadline", due: "2026-11-09", label: "Assumed" });
    await addItem(db, m, { kind: "task", due: "2026-11-12", label: "My own date" });
    await addItem(db, m, { kind: "task", due: null, label: "No date" });
    const view = (await loadMatter(db, MASTER, id, ALICE))!;
    expect(view.items.map((i) => [i.label, i.source])).toEqual([
      ["From the letter", "letter"],
      ["Assumed", "user"],
      ["My own date", "user"],
      ["No date", undefined],
    ]);
    expect(JSON.stringify(await db.select().from(items))).not.toContain("letter");
  });
});

describe("a matter's life", () => {
  it("collects messages, deadlines, documents and approvals, and lists what needs attention", async () => {
    const id = await newMatter();
    const m = (await openMatter(db, MASTER, id, ALICE))!;
    await appendMessage(db, m, { actor: ALICE, role: "user", text: "I received a tax assessment" });
    await appendMessage(db, m, { actor: "agent", role: "assistant", text: "You can object within 30 days [1].", sources: [{ id: "1", title: "StG ZH §140", url: "https://example.org/stg" }] });
    await addItem(db, m, { kind: "deadline", due: "2026-11-02", label: "Objection due" });
    await addItem(db, m, { kind: "task", due: null, label: "Find the assessment" });
    const doc = await addDocument(db, m, { name: "Objection", mime: "text/markdown", origin: "draft", text: "# Objection", bySub: "agent" });
    await requestApproval(db, m, { action: "send", summary: "Send the objection", documentId: doc });
    await updateCore(db, m, (c) => ({ ...c, facts: [...c.facts, "Assessment dated 2026-10-03"] }), "CH-ZH");

    const view = (await loadMatter(db, MASTER, id, ALICE))!;
    expect(view.core.title).toBe("Erika Muster tax appeal");
    expect(view.core.facts).toEqual(["Assessment dated 2026-10-03"]);
    expect(view.events.map((e) => e.kind)).toEqual(["message", "message"]);
    expect(view.events[1]).toMatchObject({ role: "assistant", sources: [{ id: "1" }] });
    expect(view.items.map((i) => i.label)).toEqual(["Objection due", "Find the assessment"]);
    expect(view.approvals[0]).toMatchObject({ action: "send", status: "pending", documentId: doc });
    expect((await readDocument(db, m, doc))?.text).toBe("# Objection");

    const listed = (await listMatters(db, MASTER, ALICE, "2026-10-20")).find((x) => x.id === id)!;
    expect(listed).toMatchObject({
      title: "Erika Muster tax appeal",
      jurisdiction: "CH-ZH",
      nextDue: { date: "2026-11-02", label: "Objection due" },
      pendingApprovals: 1,
    });
  });

  it("deletes everything with the matter", async () => {
    const id = await newMatter();
    const m = (await openMatter(db, MASTER, id, ALICE))!;
    await appendMessage(db, m, { actor: ALICE, role: "user", text: "x" });
    await deleteMatter(db, m);
    expect(await openMatter(db, MASTER, id, ALICE)).toBeNull();
  });
});

describe("words to hide", () => {
  it("keeps the account name when a model could recognise someone by it, and never breaks a new matter", () => {
    expect(wordsToHide("Erika Muster", ["Musterweg"])).toEqual(["Erika Muster", "Musterweg"]);
    // A one-letter or empty account name used to make every new matter fail.
    expect(wordsToHide("J", [])).toEqual([]);
    expect(wordsToHide(null, [" Acme AG ", "Acme AG"])).toEqual(["Acme AG"]);
    expect(wordsToHide("x".repeat(200))).toEqual([]);
  });
});

describe("earlier versions of a draft (round 3, item 4)", () => {
  const OLD = "Google Cloud Billing Support\n\nRe: Invoice 4455667\n\nDear team,\n\nPlease explain the charge.\n\nKind regards";
  const NEW = "Google Cloud Billing Support\n\nRe: Invoice 4455667\n\nDear team,\n\nPlease refund the second charge. Thank you; happy to discuss by phone.\n\nKind regards";

  it("marks an older draft with the same purpose as superseded by the newest, without writing anything", async () => {
    const id = await createMatter(db, MASTER, { ownerSub: "owner-s", core: { title: "Refund", summary: "", area: "", facts: [], hide: [] } });
    const m = (await openMatter(db, MASTER, id, "owner-s"))!;
    const old = await addDocument(db, m, { name: "Refund request", mime: "text/markdown", origin: "draft", text: OLD, bySub: "agent" });
    const next = await addDocument(db, m, { name: "Billing dispute letter", mime: "text/markdown", origin: "draft", to: "company", text: NEW, bySub: "agent" });
    const docs = (await loadMatter(db, MASTER, id, "owner-s"))!.documents;
    expect(docs.find((d) => d.id === old)!.supersededBy).toBe(next);
    expect(docs.find((d) => d.id === next)!.supersededBy).toBeUndefined();
  });

  it("keeps drafts to different addressees current, even for the same reference", async () => {
    const id = await createMatter(db, MASTER, { ownerSub: "owner-s", core: { title: "Refund", summary: "", area: "", facts: [], hide: [] } });
    const m = (await openMatter(db, MASTER, id, "owner-s"))!;
    await addDocument(db, m, { name: "Refund request", mime: "text/markdown", origin: "draft", text: OLD, bySub: "agent" });
    await addDocument(db, m, { name: "Card issuer letter", mime: "text/markdown", origin: "draft", to: "company", text: NEW.replace("Google Cloud Billing Support", "Example Bank AG"), bySub: "agent" });
    const docs = (await loadMatter(db, MASTER, id, "owner-s"))!.documents;
    expect(docs.every((d) => !d.supersededBy)).toBe(true);
  });
});

describe("a title from the first words (round 3, item 17)", () => {
  it("drops the salutation", () => {
    expect(fallbackTitle("Dear Mr X, We write about a disputed invoice")).not.toMatch(/^Dear/);
    expect(fallbackTitle("Dear Mr X, We write about a disputed invoice")).toBe("We write about a disputed invoice");
    expect(fallbackTitle("QA TEST, delete me. Dear Mr Andrew Martin, We write about a disputed invoice", ["Andrew Martin"])).toBe("QA TEST, delete me. We write about a disputed invoice");
    expect(fallbackTitle("Sehr geehrte Frau Muster\nWir schreiben wegen Ihrer Rechnung.")).toBe("Wir schreiben wegen Ihrer Rechnung.");
  });
  it("prefers the subject line", () => {
    expect(fallbackTitle("Muster Telecom AG\nDear Mr X,\nRe: Disputed invoice no. 123\nWe write about …")).toBe("Disputed invoice no. 123");
    expect(fallbackTitle("Betreff: Mietzinserhöhung per 1. April\nSehr geehrte Damen und Herren")).toBe("Mietzinserhöhung per 1. April");
  });
  it("removes words the owner hides", () => {
    expect(fallbackTitle("Invoice for Erika Muster from the gym", ["Erika Muster"])).toBe("Invoice for from the gym");
  });
});
