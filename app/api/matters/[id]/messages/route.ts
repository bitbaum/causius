import { z } from "zod";
import { locales } from "@/i18n/routing";
import { callerKey, limits, tooMany } from "@/lib/limits";
import { postRoomMessage } from "@/lib/matters/case-space";
import type { TurnError } from "@/lib/matters/agent";
import { body, context, json } from "@/lib/matters/http";
import { turnRunner } from "@/lib/matters/turns";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const Message = z.object({
  text: z.string().trim().min(1).max(20_000),
  /** The reader's own model, from their browser. Validated against ai-kit's closed list. */
  byok: z.unknown().optional(),
  /** A free model the reader picked; honoured only if this deployment offers it. */
  model: z.string().max(120).optional(),
  /** The language of the reader's interface: the agent answers in it. */
  locale: z.enum(locales).optional(),
  /** The browser's own id for this send: the same one twice is one turn and one message. */
  idempotencyKey: z.string().min(8).max(80).optional(),
});

const STATUS: Record<TurnError, number> = {
  not_found: 404,
  not_allowed: 403,
  not_configured: 503,
  busy: 503,
  bad_own_model: 400,
  cancelled: 409,
};

/**
 * POST /api/matters/:id/messages — write to the matter. The turn is recorded
 * with the message and the answer is 202: the agent works it in the server
 * (lib/matters/turns.ts), whether or not this request, or the page, is still
 * there. The screen follows the turn through GET /api/matters/:id.
 */
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await context();
  if (ctx instanceof Response) return ctx;
  const parsed = Message.safeParse(await body(request));
  if (!parsed.success) return json({ error: "bad_request" }, 400);
  const own = parsed.data.byok !== undefined && parsed.data.byok !== null;
  const allowed = (own ? limits.turnOwn : limits.turnFree).check(callerKey(request, `turn:${ctx.sub}`));
  if (!allowed.allowed) return tooMany(allowed);

  const id = (await params).id;
  const shared = await postRoomMessage(ctx.db, ctx.master, id, ctx.sub, parsed.data.text, parsed.data.idempotencyKey);
  if (shared === "posted") return json({ posted: true }, 201);
  if (shared !== "legacy") return json({ error: shared }, STATUS[shared]);
  const outcome = await turnRunner(ctx.db, ctx.master, process.env).enqueue({
    matterId: id,
    sub: ctx.sub,
    text: parsed.data.text,
    byok: parsed.data.byok,
    model: parsed.data.model,
    locale: parsed.data.locale,
    idempotencyKey: parsed.data.idempotencyKey,
    ownerName: ctx.name,
  });
  if (!outcome.ok) return json({ error: outcome.error }, STATUS[outcome.error]);
  return json({ turn: outcome.turn }, 202);
}
