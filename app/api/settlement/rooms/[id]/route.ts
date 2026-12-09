import { encryptionConfigured, masterKey } from "@/lib/crypto";
import { dbConfigured, getDb } from "@/lib/db";
import { readSettlementRoom } from "@/lib/settlement-rooms";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Context = { params: Promise<{ id: string }> };

export async function GET(request: Request, context: Context) {
  if (!dbConfigured() || !encryptionConfigured()) {
    return Response.json({ error: "not_configured" }, { status: 503 });
  }
  const { id } = await context.params;
  const token = request.headers.get("x-settlement-token");
  const room = await readSettlementRoom(getDb(), masterKey(), id, token);
  if (!room) return Response.json({ error: "not_found" }, { status: 404 });
  return Response.json({ room });
}
