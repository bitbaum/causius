import { context, json } from "@/lib/matters/http";
import { turnRunner } from "@/lib/matters/turns";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** POST /api/matters/:id/turns/cancel — the Stop button: the matter's queued and running turns end. */
export async function POST(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await context();
  if (ctx instanceof Response) return ctx;
  const stopped = await turnRunner(ctx.db, ctx.master, process.env).cancel((await params).id, ctx.sub);
  return json({ ok: true, stopped });
}
