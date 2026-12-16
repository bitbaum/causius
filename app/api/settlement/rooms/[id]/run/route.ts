import { encryptionConfigured, masterKey } from "@/lib/crypto";
import { dbConfigured, getDb } from "@/lib/db";
import { callerKey, limits, tooMany } from "@/lib/limits";
import type { SettlementError } from "@/lib/settlement";
import { RunRoomSchema, runRoomSettlement } from "@/lib/settlement-rooms";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Context = { params: Promise<{ id: string }> };

const STATUS: Record<SettlementError | "not_found" | "waiting_other_party", number> = {
  not_found: 404,
  waiting_other_party: 409,
  not_configured: 503,
  busy: 503,
  unreadable_analysis: 502,
  bad_own_model: 400,
};

export async function POST(request: Request, context: Context) {
  if (!dbConfigured() || !encryptionConfigured()) {
    return Response.json({ error: "not_configured" }, { status: 503 });
  }

  let body: unknown = {};
  try {
    const text = await request.text();
    if (text.trim()) body = JSON.parse(text);
  } catch {
    return Response.json({ error: "bad_request" }, { status: 400 });
  }
  const parsed = RunRoomSchema.safeParse(body);
  if (!parsed.success) {
    return Response.json({ error: "bad_request" }, { status: 400 });
  }

  const own = parsed.data.byok !== undefined && parsed.data.byok !== null;
  const limiter = own ? limits.analyzeOwn : limits.analyzeFree;
  const allowed = limiter.check(callerKey(request, own ? "settlement-room-run-own" : "settlement-room-run"));
  if (!allowed.allowed) return tooMany(allowed);

  const { id } = await context.params;
  const token = request.headers.get("x-settlement-token");
  const outcome = await runRoomSettlement(getDb(), masterKey(), id, token, {
    locale: parsed.data.locale,
    byok: parsed.data.byok,
    env: process.env,
    signal: request.signal,
  });
  if (!outcome.ok) {
    return Response.json({ error: outcome.error }, { status: STATUS[outcome.error] });
  }
  console.info(`[settlement-room] served by ${outcome.servedBy}${outcome.ownModel ? " (own key)" : ""}`);
  return Response.json({ room: outcome.room, ownModel: outcome.ownModel });
}
