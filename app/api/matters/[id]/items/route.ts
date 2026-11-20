import { z } from "zod";
import { body, context, guarded, json } from "@/lib/matters/http";
import { addItem, openMatter } from "@/lib/matters/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const Create = z.object({
  label: z.string().trim().min(1).max(200),
  due: z.iso.date().nullable().optional(),
});

/** POST /api/matters/:id/items — add a personal task or target date to the matter. */
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await context();
  if (ctx instanceof Response) return ctx;
  const parsed = Create.safeParse(await body(request));
  if (!parsed.success) return json({ error: "bad_request" }, 400);
  const m = await openMatter(ctx.db, ctx.master, (await params).id, ctx.sub);
  if (!m) return json({ error: "not_found" }, 404);
  if (m.role === "observer") return json({ error: "not_allowed" }, 403);
  return guarded(async () => {
    const id = await addItem(ctx.db, m, { kind: "task", due: parsed.data.due ?? null, label: parsed.data.label });
    return json({ id }, 201);
  });
}
