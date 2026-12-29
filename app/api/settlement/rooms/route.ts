import { encryptionConfigured, masterKey } from "@/lib/crypto";
import { dbConfigured, getDb } from "@/lib/db";
import { callerKey, limits, tooMany } from "@/lib/limits";
import { CreateRoomSchema, createSettlementRoom } from "@/lib/settlement-rooms";

/**
 * POST /api/settlement/rooms — create a sealed two-party settlement room.
 * Returns Party A's token and a single-use invite for Party B, never Party B's
 * token. Both are shown once and stored in Postgres as SHA-256 hashes.
 */
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  if (!dbConfigured() || !encryptionConfigured()) {
    return Response.json({ error: "not_configured" }, { status: 503 });
  }
  const allowed = limits.matterCreate.check(callerKey(request, "settlement-room-create"));
  if (!allowed.allowed) return tooMany(allowed);

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "bad_request" }, { status: 400 });
  }
  const parsed = CreateRoomSchema.safeParse(body);
  if (!parsed.success) {
    const empty = parsed.error.issues.some((i) => i.message === "empty");
    return Response.json({ error: empty ? "empty" : "bad_request" }, { status: 400 });
  }

  const created = await createSettlementRoom(getDb(), masterKey(), parsed.data);
  return Response.json(created, { status: 201 });
}
