import { encryptionConfigured, masterKey } from "@/lib/crypto";
import { dbConfigured, getDb } from "@/lib/db";
import { callerKey, limits, tooMany } from "@/lib/limits";
import { DecideRoomSchema, decideSettlementRoom } from "@/lib/settlement-rooms";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Context = { params: Promise<{ id: string }> };

export async function POST(request: Request, context: Context) {
  if (!dbConfigured() || !encryptionConfigured()) {
    return Response.json({ error: "not_configured" }, { status: 503 });
  }
  const allowed = limits.helperWrite.check(callerKey(request, "settlement-room-decide"));
  if (!allowed.allowed) return tooMany(allowed);

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "bad_request" }, { status: 400 });
  }
  const parsed = DecideRoomSchema.safeParse(body);
  if (!parsed.success) {
    return Response.json({ error: "bad_request" }, { status: 400 });
  }

  const { id } = await context.params;
  const token = request.headers.get("x-settlement-token");
  const outcome = await decideSettlementRoom(getDb(), masterKey(), id, token, parsed.data);
  if (!outcome.ok) {
    const status = outcome.error === "not_found" ? 404 : outcome.error === "invalid_option" ? 400 : 409;
    return Response.json({ error: outcome.error }, { status });
  }
  return Response.json({ room: outcome.room });
}
