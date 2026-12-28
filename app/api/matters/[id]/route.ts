import { z } from "zod";
import { roomState } from "@/lib/matters/case-space";
import { listContacts } from "@/lib/matters/contacts";
import { body, context, guarded, json } from "@/lib/matters/http";
import { latestTurns, turnRunner } from "@/lib/matters/turns";
import { deleteMatter, JURISDICTION, loadMatter, openMatter, setJurisdiction, updateCore } from "@/lib/matters/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

/** GET /api/matters/:id — the whole matter, for someone who takes part in it. */
export async function GET(_request: Request, { params }: Params) {
  const ctx = await context();
  if (ctx instanceof Response) return ctx;
  const id = (await params).id;
  // The first request after a start also picks up what a restart interrupted.
  turnRunner(ctx.db, ctx.master, process.env);
  const view = await loadMatter(ctx.db, ctx.master, id, ctx.sub);
  if (!view) return json({ error: "not_found" }, 404);
  return json({
    matter: view,
    room: await roomState(ctx.db, ctx.master, id, ctx.sub),
    contacts: await listContacts(ctx.db, ctx.master, id, ctx.sub),
    turn: (await latestTurns(ctx.db, [id])).get(id) ?? null,
  });
}

const Patch = z.object({
  title: z.string().trim().min(1).max(200).optional(),
  hide: z.array(z.string().trim().min(2).max(120)).max(100).optional(),
  /** The place whose law applies: a code, or null to clear it. Only the owner sets it. */
  jurisdiction: z.union([z.string().trim().toUpperCase().regex(JURISDICTION), z.null()]).optional(),
});

/** PATCH /api/matters/:id — rename, set the jurisdiction, or change the words kept from models. */
export async function PATCH(request: Request, { params }: Params) {
  const ctx = await context();
  if (ctx instanceof Response) return ctx;
  const parsed = Patch.safeParse(await body(request));
  if (!parsed.success) return json({ error: "bad_request" }, 400);
  const m = await openMatter(ctx.db, ctx.master, (await params).id, ctx.sub);
  if (!m) return json({ error: "not_found" }, 404);
  // The words kept from models are the owner's own personal details.
  if (parsed.data.hide && m.role !== "owner") return json({ error: "not_allowed" }, 403);
  if (parsed.data.jurisdiction !== undefined && m.role !== "owner") return json({ error: "not_allowed" }, 403);
  return guarded(async () => {
    await updateCore(ctx.db, m, (c) => ({
      ...c,
      title: parsed.data.title ?? c.title,
      hide: parsed.data.hide ?? c.hide,
    }));
    // The owner's word replaces whatever Causius set, and is theirs from then on.
    if (parsed.data.jurisdiction !== undefined) await setJurisdiction(ctx.db, m, parsed.data.jurisdiction, "owner");
    return json({ ok: true });
  });
}

/** DELETE /api/matters/:id — gone, with everything in it. Owner only. */
export async function DELETE(_request: Request, { params }: Params) {
  const ctx = await context();
  if (ctx instanceof Response) return ctx;
  const m = await openMatter(ctx.db, ctx.master, (await params).id, ctx.sub);
  if (!m) return json({ error: "not_found" }, 404);
  return guarded(async () => {
    await deleteMatter(ctx.db, m);
    return json({ ok: true });
  });
}
