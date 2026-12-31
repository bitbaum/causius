import { randomUUID } from "node:crypto";
import { afterEach, beforeEach, expect, it } from "vitest";
import { mayOpen } from "@bitbaum/adminkit";
import { schema, type Db } from "../db";
import { testDb } from "../test/db";
import { disputes, usage, waitingReviews } from "./facts";
import { office } from "./office";
import { safety } from "./spend-paths";

let db: Db;
let close: () => Promise<void>;
beforeEach(async () => ({ db, close } = await testDb()));
afterEach(() => close());

const matter = (over: Partial<typeof schema.matters.$inferInsert> = {}) => ({ id: randomUUID(), ownerSub: "u1", sealedKey: "k", sealed: "s", ...over });

it("counts people, matters and rooms, and names nobody", async () => {
  await db.insert(schema.user).values({ id: "u1", name: "Hidden Name", email: "hidden@example.org" });
  await db.insert(schema.matters).values([matter(), matter({ roomShared: true }), matter({ status: "closed" })]);
  await db.insert(schema.settlementRooms).values({ id: randomUUID(), sealedKey: "k", partyATokenHash: "a", partyBTokenHash: "b", sealedShared: "s", sealedPartyA: "a", status: "settled" });

  const report = await usage(db);
  expect(report.people).toBe(1);
  expect(report.did.map((d) => d.what).sort()).toEqual(["Opened a matter", "Opened a settlement room"]);
  expect(JSON.stringify(report)).not.toMatch(/hidden/i);
  expect(await disputes(db)).toEqual({ matters: { open: 2, waiting: 0, closed: 1 }, shared: 1, rooms: { waiting_b: 0, ready: 0, proposed: 0, settled: 1, declined: 0 } });
});

it("says nothing waits when nothing does, and counts an empty product as zero", async () => {
  expect(await waitingReviews(db)).toEqual({ count: 0, since: null });
  expect((await disputes(db)).matters.open).toBe(0);
  expect((await usage(db)).people).toBe(0);
});

it("money, growth and compliance are never for staff", () => {
  for (const id of ["money", "numbers", "spend", "sales", "partners", "marketing", "compliance"]) expect(mayOpen(office, id, "staff"), id).toBe(false);
  expect(mayOpen(office, "people", "admin")).toBe(false);
});

it("judges spending from the names of settings, never showing a value", () => {
  const judged = safety({ GROQ_API_KEY: "secret-value" });
  expect(judged.safe).toBe(true);
  expect(judged.paths.find((p) => p.id === "own-key")?.verdict).toBe("never");
  expect(JSON.stringify(judged)).not.toContain("secret-value");
});
