import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Db } from "./db";
import { settlementRooms } from "./db/schema";
import { SAMPLE_SETTLEMENT_INPUT, SAMPLE_SETTLEMENT_RESULT } from "./settlement";
import {
  createSettlementRoom,
  decideSettlementRoom,
  readSettlementRoom,
  runRoomSettlement,
  submitPartyFacts,
} from "./settlement-rooms";
import { MASTER, testDb } from "./test/db";

let db: Db;
let close: () => Promise<void>;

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
    expect(raw?.partyBTokenHash).not.toBe(created.partyBToken);

    // Party B sees shared contract, NEVER Party A's raw private statement.
    const viewB = await readSettlementRoom(db, MASTER, created.id, created.partyBToken);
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
      created.partyBToken,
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
    const created = await createSettlementRoom(db, MASTER, {
      title: SAMPLE_SETTLEMENT_INPUT.title,
      jurisdiction: SAMPLE_SETTLEMENT_INPUT.jurisdiction,
      contract: SAMPLE_SETTLEMENT_INPUT.contract,
      partyALabel: SAMPLE_SETTLEMENT_INPUT.partyALabel,
      partyBLabel: SAMPLE_SETTLEMENT_INPUT.partyBLabel,
      partyAFacts: SAMPLE_SETTLEMENT_INPUT.partyAFacts,
    });
    await submitPartyFacts(db, MASTER, created.id, created.partyBToken, SAMPLE_SETTLEMENT_INPUT.partyBFacts);

    // Mock OpenRouter/Groq response via fetchImpl so no network is touched.
    const mockFetch: typeof fetch = async () =>
      new Response(
        JSON.stringify({
          choices: [{ message: { content: JSON.stringify(SAMPLE_SETTLEMENT_RESULT) } }],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      );

    const ran = await runRoomSettlement(db, MASTER, created.id, created.partyAToken, {
      locale: "en",
      env: { GROQ_API_KEY: "test-key" },
      fetchImpl: mockFetch,
    });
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
    const decBMismatch = await decideSettlementRoom(db, MASTER, created.id, created.partyBToken, {
      decision: "accepted",
      optionId: "opt-2",
    });
    expect(decBMismatch.ok).toBe(true);
    if (!decBMismatch.ok) return;
    expect(decBMismatch.room.status).toBe("proposed");
    expect(decBMismatch.room.decisionMismatch).toBe(true);
    expect(decBMismatch.room.agreedOptionId).toBeNull();

    // Party B aligns on opt-1: flips to settled!
    const decBMatch = await decideSettlementRoom(db, MASTER, created.id, created.partyBToken, {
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
