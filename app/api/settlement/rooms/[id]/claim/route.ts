import { encryptionConfigured, masterKey } from "@/lib/crypto";
import { dbConfigured, getDb } from "@/lib/db";
import { callerKey, limits, tooMany } from "@/lib/limits";
import { claimPartyBInvite } from "@/lib/settlement-rooms";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Context = { params: Promise<{ id: string }> };

/**
 * POST /api/settlement/rooms/:id/claim — exchange the invite (sent as
 * `X-Settlement-Token`) for Party B's own token. Works once; a used invite and a
 * wrong one get the same 404.
 */
export async function POST(request: Request, context: Context) {
  if (!dbConfigured() || !encryptionConfigured()) {
    return Response.json({ error: "not_configured" }, { status: 503 });
  }
  const allowed = limits.helperWrite.check(callerKey(request, "settlement-room-claim"));
  if (!allowed.allowed) return tooMany(allowed);

  const { id } = await context.params;
  const claimed = await claimPartyBInvite(getDb(), masterKey(), id, request.headers.get("x-settlement-token"));
  if (!claimed) return Response.json({ error: "not_found" }, { status: 404 });
  return Response.json(claimed);
}
