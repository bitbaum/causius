import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Db } from "./db";
import { settlementRooms } from "./db/schema";
import { SAMPLE_SETTLEMENT_INPUT, SAMPLE_SETTLEMENT_RESULT } from "./settlement";
import {
  claimPartyBInvite,
  createSettlementRoom,
  decideSettlementRoom,
  readSettlementRoom,
  runRoomSettlement,
  submitPartyFacts,
  hashToken,
} from "./settlement-rooms";
import { MASTER, testDb } from "./test/db";

let db: Db;
let close: () => Promise<void>;

/** Party B opens the invite, as the page does. */
async function join(room: { id: string; partyBInvite: string }): Promise<string> {
  const claimed = await claimPartyBInvite(db, MASTER, room.id, room.partyBInvite);
  if (!claimed) throw new Error("the invite could not be claimed");
  return claimed.partyBToken;
}

const newRoom = () =>
  createSettlementRoom(db, MASTER, {
    title: SAMPLE_SETTLEMENT_INPUT.title,
    jurisdiction: SAMPLE_SETTLEMENT_INPUT.jurisdiction,
    contract: SAMPLE_SETTLEMENT_INPUT.contract,
    partyALabel: SAMPLE_SETTLEMENT_INPUT.partyALabel,
    partyBLabel: SAMPLE_SETTLEMENT_INPUT.partyBLabel,
    partyAFacts: SAMPLE_SETTLEMENT_INPUT.partyAFacts,
  });

// Answers as the model would, so no network is touched.
const mockFetch: typeof fetch = async () =>
  new Response(
    JSON.stringify({ choices: [{ message: { content: JSON.stringify(SAMPLE_SETTLEMENT_RESULT) } }] }),
    { status: 200, headers: { "Content-Type": "application/json" } },
  );
const RUN = { locale: "en" as const, env: { GROQ_API_KEY: "test-key" }, fetchImpl: mockFetch };
const FACTS_B = "SECRET_PARTY_B_STRATEGY: They missed 15 October without a written Change Order.";

beforeAll(async () => ({ db, close } = await testDb()), 60_000);
afterAll(() => close());

describe("two-party sealed settlement rooms", () => {
  it("isolates each party's private facts and seals all content at rest", async () => {
    const created = await createSettlementRoom(db, MASTER, {
      title: SAMPLE_SETTLEMENT_INPUT.title,
      jurisdiction: SAMPLE_SETTLEMENT_INPUT.jurisdiction,
      contract: SAMPLE_SETTLEMENT_INPUT.contract,
      partyALabel: SAMPLE_SETTLEMENT_INPUT.partyALabel,
      partyBLabel: SAMPLE_SETTLEMENT_INPUT.partyBLabel,
      partyAFacts: "SECRET_PARTY_A_BOTTOM_LINE: We delivered on 3 November after their scope email.",
    });

    expect(created.room.role).toBe("a");
    expect(created.room.status).toBe("waiting_b");
    expect(created.room.myFacts).toContain("SECRET_PARTY_A_BOTTOM_LINE");
    expect(created.room.otherSubmitted).toBe(false);

    // Raw Postgres row must contain zero plaintext facts or tokens.
    const [raw] = await db
      .select()
      .from(settlementRooms)
      .where(eq(settlementRooms.id, created.id));
    expect(raw?.sealedPartyA).not.toContain("SECRET_PARTY_A_BOTTOM_LINE");
    expect(raw?.partyATokenHash).not.toBe(created.partyAToken);
    expect(raw?.partyBTokenHash).not.toBe(created.partyBInvite);
    const partyBToken = await join(created);

    // Party B sees shared contract, NEVER Party A's raw private statement.
    const viewB = await readSettlementRoom(db, MASTER, created.id, partyBToken);
    expect(viewB?.role).toBe("b");
    expect(viewB?.shared.contract).toContain("Milestone 2");
    expect(viewB?.myFacts).toBeNull();
    expect(viewB?.otherSubmitted).toBe(true);
    expect(JSON.stringify(viewB)).not.toContain("SECRET_PARTY_A_BOTTOM_LINE");

    // Wrong token is rejected cleanly.
    expect(await readSettlementRoom(db, MASTER, created.id, "wrong-token-value-123456")).toBeNull();
    expect(await readSettlementRoom(db, MASTER, "not-a-uuid", created.partyAToken)).toBeNull();

    // Party B submits their private side.
    const subB = await submitPartyFacts(
      db,
      MASTER,
      created.id,
      partyBToken,
      "SECRET_PARTY_B_STRATEGY: They missed 15 October without a written Change Order.",
    );
    expect(subB.ok).toBe(true);
    if (!subB.ok) return;
    expect(subB.room.status).toBe("ready");
    expect(subB.room.myFacts).toContain("SECRET_PARTY_B_STRATEGY");

    // Party A still NEVER sees Party B's raw statement.
    const viewA2 = await readSettlementRoom(db, MASTER, created.id, created.partyAToken);
    expect(viewA2?.status).toBe("ready");
    expect(viewA2?.otherSubmitted).toBe(true);
    expect(JSON.stringify(viewA2)).not.toContain("SECRET_PARTY_B_STRATEGY");
  });

  it("runs double-blind mutual sign-off and settles only when both pick the same option", async () => {
    const created = await newRoom();
    const partyBToken = await join(created);
    await submitPartyFacts(db, MASTER, created.id, partyBToken, SAMPLE_SETTLEMENT_INPUT.partyBFacts);

    const ran = await runRoomSettlement(db, MASTER, created.id, created.partyAToken, RUN);
    expect(ran.ok).toBe(true);
    if (!ran.ok) return;
    expect(ran.room.status).toBe("proposed");
    expect(ran.room.analysis?.options.length).toBeGreaterThanOrEqual(2);

    // Party A accepts opt-1: Party B knows A decided, not settled yet.
    const decA = await decideSettlementRoom(db, MASTER, created.id, created.partyAToken, {
      decision: "accepted",
      optionId: "opt-1",
    });
    expect(decA.ok).toBe(true);
    if (!decA.ok) return;
    expect(decA.room.status).toBe("proposed");
    expect(decA.room.agreedOptionId).toBeNull();

    // Party B accepts opt-2: mismatch flagged, still proposed.
    const decBMismatch = await decideSettlementRoom(db, MASTER, created.id, partyBToken, {
      decision: "accepted",
      optionId: "opt-2",
    });
    expect(decBMismatch.ok).toBe(true);
    if (!decBMismatch.ok) return;
    expect(decBMismatch.room.status).toBe("proposed");
    expect(decBMismatch.room.decisionMismatch).toBe(true);
    expect(decBMismatch.room.agreedOptionId).toBeNull();

    // Party B aligns on opt-1: flips to settled!
    const decBMatch = await decideSettlementRoom(db, MASTER, created.id, partyBToken, {
      decision: "accepted",
      optionId: "opt-1",
    });
    expect(decBMatch.ok).toBe(true);
    if (!decBMatch.ok) return;
    expect(decBMatch.room.status).toBe("settled");
    expect(decBMatch.room.decisionMismatch).toBe(false);
    expect(decBMatch.room.agreedOptionId).toBe("opt-1");
  });
});

describe("Party B's invite", () => {
  it("never gives the creator a key that opens Party B's side", async () => {
    const created = await newRoom();
    const partyBToken = await join(created);
    await submitPartyFacts(db, MASTER, created.id, partyBToken, FACTS_B);
    await runRoomSettlement(db, MASTER, created.id, created.partyAToken, RUN);

    // Everything Party A was given, tried on everything Party B can do.
    expect(JSON.stringify(created)).not.toContain(partyBToken);
    const viewA = await readSettlementRoom(db, MASTER, created.id, created.partyAToken);
    expect(viewA?.role).toBe("a");
    expect(JSON.stringify(viewA)).not.toContain("SECRET_PARTY_B_STRATEGY");
    expect(viewA?.otherLockedOut).toBe(false);

    const invite = created.partyBInvite;
    const accept = { decision: "accepted", optionId: "opt-1" } as const;
    expect(await readSettlementRoom(db, MASTER, created.id, invite)).toBeNull();
    expect(await decideSettlementRoom(db, MASTER, created.id, invite, accept)).toEqual({ ok: false, error: "not_found" });

    // Party A's own decision stays Party A's.
    await decideSettlementRoom(db, MASTER, created.id, created.partyAToken, accept);
    const viewB = await readSettlementRoom(db, MASTER, created.id, partyBToken);
    expect(viewB?.myDecision).toBe("pending");
    expect(viewB?.myFacts).toBe(FACTS_B);
  });

  it("opens nothing before it is claimed", async () => {
    const { id, partyBInvite } = await newRoom();
    expect(await readSettlementRoom(db, MASTER, id, partyBInvite)).toBeNull();
    expect(await submitPartyFacts(db, MASTER, id, partyBInvite, FACTS_B)).toEqual({ ok: false, error: "not_found" });
    expect(await runRoomSettlement(db, MASTER, id, partyBInvite, RUN)).toEqual({ ok: false, error: "not_found" });
  });

  it("is dead after one claim, and the claimed key works", async () => {
    const created = await newRoom();
    const partyBToken = await join(created);
    expect(await claimPartyBInvite(db, MASTER, created.id, created.partyBInvite)).toBeNull();
    expect(await readSettlementRoom(db, MASTER, created.id, created.partyBInvite)).toBeNull();
    // The key itself is not an invite: it cannot be traded for another.
    expect(await claimPartyBInvite(db, MASTER, created.id, partyBToken)).toBeNull();
    expect((await readSettlementRoom(db, MASTER, created.id, partyBToken))?.role).toBe("b");
    expect((await submitPartyFacts(db, MASTER, created.id, partyBToken, FACTS_B)).ok).toBe(true);
  });

  it("lets exactly one of several simultaneous claims through", async () => {
    const { id, partyBInvite } = await newRoom();
    const claims = await Promise.all(Array.from({ length: 5 }, () => claimPartyBInvite(db, MASTER, id, partyBInvite)));
    const won = claims.filter((c) => c !== null);
    expect(won).toHaveLength(1);
    expect((await readSettlementRoom(db, MASTER, id, won[0]!.partyBToken))?.role).toBe("b");
  });

  it("refuses a wrong key, Party A's key and another room's invite", async () => {
    const [one, two] = [await newRoom(), await newRoom()];
    for (const key of ["wrong-token-value-123456", "", null, one.partyAToken, two.partyBInvite]) {
      expect(await claimPartyBInvite(db, MASTER, one.id, key)).toBeNull();
    }
    expect(await claimPartyBInvite(db, MASTER, "not-a-uuid", one.partyBInvite)).toBeNull();
    // None of that used up the invite.
    expect(await join(one)).toBeTruthy();
  });
});

describe("rooms from before the invite worked once", () => {
  // Their row holds the hash of a link both parties may have, and no claim date.
  it("turns the shared link into an invite while Party B has written nothing", async () => {
    const old = await newRoom();
    await db.update(settlementRooms).set({ partyBTokenHash: hashToken("legacy-shared-link-0001") }).where(eq(settlementRooms.id, old.id));
    expect(await readSettlementRoom(db, MASTER, old.id, "legacy-shared-link-0001")).toBeNull();
    const claimed = await claimPartyBInvite(db, MASTER, old.id, "legacy-shared-link-0001");
    expect(claimed?.room.role).toBe("b");
  });

  it("closes the shared link once Party B's statement is in the room", async () => {
    const old = await newRoom();
    await submitPartyFacts(db, MASTER, old.id, await join(old), FACTS_B);
    await db
      .update(settlementRooms)
      .set({ partyBTokenHash: hashToken("legacy-shared-link-0002"), partyBClaimedAt: null })
      .where(eq(settlementRooms.id, old.id));

    expect(await readSettlementRoom(db, MASTER, old.id, "legacy-shared-link-0002")).toBeNull();
    expect(await claimPartyBInvite(db, MASTER, old.id, "legacy-shared-link-0002")).toBeNull();
    // Party A keeps their side and is told why the other one is closed.
    expect((await readSettlementRoom(db, MASTER, old.id, old.partyAToken))?.otherLockedOut).toBe(true);
  });
});
