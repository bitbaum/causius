import { afterAll, beforeAll, expect, it, vi } from "vitest";
import type { Db } from "@/lib/db";
import { MASTER, testDb } from "@/lib/test/db";

let db: Db;
let close: () => Promise<void>;
vi.mock("@/lib/db", () => ({ dbConfigured: () => true, getDb: () => db }));
vi.mock("@/lib/crypto", async (original) => ({
  ...(await original<typeof import("@/lib/crypto")>()),
  encryptionConfigured: () => true,
  masterKey: () => MASTER,
}));

beforeAll(async () => ({ db, close } = await testDb()), 60_000);
afterAll(() => close());

it("gives the creator an invite, and Party B's key only to whoever claims it", async () => {
  const { POST: create } = await import("./route");
  const { GET: read } = await import("./[id]/route");
  const { POST: claim } = await import("./[id]/claim/route");

  const made = await create(
    new Request("http://localhost/api/settlement/rooms", {
      method: "POST",
      body: JSON.stringify({ title: "Invented dispute", partyAFacts: "An invented statement of the facts." }),
    }),
  );
  expect(made.status).toBe(201);
  const created = (await made.json()) as { id: string; partyAToken: string; partyBInvite: string };
  expect(Object.keys(created).sort()).toEqual(["id", "partyAToken", "partyBInvite", "room"]);

  const context = { params: Promise.resolve({ id: created.id }) };
  const send = (key: string) => new Request("http://localhost/x", { method: "POST", headers: { "X-Settlement-Token": key } });
  const open = (key: string) => read(new Request("http://localhost/x", { headers: { "X-Settlement-Token": key } }), context);

  expect((await open(created.partyBInvite)).status).toBe(404);
  const claimed = await claim(send(created.partyBInvite), context);
  expect(claimed.status).toBe(200);
  const { partyBToken } = (await claimed.json()) as { partyBToken: string };
  expect((await open(partyBToken)).status).toBe(200);
  expect((await claim(send(created.partyBInvite), context)).status).toBe(404);
  expect((await open(created.partyBInvite)).status).toBe(404);
});
