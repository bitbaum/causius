import { callerKey, limits, tooMany } from "@/lib/limits";
import {
  analyzeSettlement,
  SettlementRequestSchema,
  type SettlementError,
} from "@/lib/settlement";

/**
 * POST /api/settlement — contract + both parties' facts in, symmetric offense,
 * defense, and non-binding fair settlement proposal out.
 *
 * Nothing is stored or logged about the dispute — only which model link served
 * the call. Personal details are redacted in the browser before this route is
 * called and restored on the way back.
 */
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const STATUS: Record<SettlementError, number> = {
  not_configured: 503,
  busy: 503,
  unreadable_analysis: 502,
  bad_own_model: 400,
};

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "bad_request" }, { status: 400 });
  }
  const parsed = SettlementRequestSchema.safeParse(body);
  if (!parsed.success) {
    const empty = parsed.error.issues.some((i) => i.message === "empty");
    return Response.json({ error: empty ? "empty" : "bad_request" }, { status: 400 });
  }

  const own = parsed.data.byok !== undefined && parsed.data.byok !== null;
  const limiter = own ? limits.analyzeOwn : limits.analyzeFree;
  const allowed = limiter.check(callerKey(request, own ? "settlement-own" : "settlement"));
  if (!allowed.allowed) return tooMany(allowed);

  const outcome = await analyzeSettlement(parsed.data, {
    env: process.env,
    signal: request.signal,
  });
  if (!outcome.ok) {
    return Response.json({ error: outcome.error }, { status: STATUS[outcome.error] });
  }
  console.info(`[settlement] served by ${outcome.servedBy}${outcome.ownModel ? " (own key)" : ""}`);
  return Response.json({ settlement: outcome.settlement, ownModel: outcome.ownModel });
}
