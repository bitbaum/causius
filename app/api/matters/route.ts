import { z } from "zod";
import { callerKey, limits, tooMany } from "@/lib/limits";
import { locales } from "@/i18n/routing";
import { body, context, json } from "@/lib/matters/http";
import { createMatter, DEFAULT_TITLE, JURISDICTION, listMatters, wordsToHide } from "@/lib/matters/store";
import { latestTurns, turnRunner } from "@/lib/matters/turns";
import { WORKFLOW_IDS } from "@/lib/workflows";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** GET /api/matters — the signed-in person's matters. */
export async function GET() {
  const ctx = await context();
  if (ctx instanceof Response) return ctx;
  turnRunner(ctx.db, ctx.master, process.env);
  const list = await listMatters(ctx.db, ctx.master, ctx.sub);
  const states = await latestTurns(ctx.db, list.map((m) => m.id));
  return json({ matters: list.map((m) => ({ ...m, turn: states.get(m.id) ?? null })) });
}

const Create = z.object({
  title: z.string().trim().min(1).max(200).optional(),
  jurisdiction: z.string().trim().toUpperCase().regex(JURISDICTION).optional(),
  hide: z.array(z.string().trim().min(2).max(120)).max(100).optional(),
  workflow: z.enum(WORKFLOW_IDS).optional(),
  /** The first message: when it comes with the matter, the server starts the first turn in this request. */
  text: z.string().trim().min(1).max(20_000).optional(),
  byok: z.unknown().optional(),
  model: z.string().max(120).optional(),
  locale: z.enum(locales).optional(),
  idempotencyKey: z.string().min(8).max(80).optional(),
});

/**
 * POST /api/matters — open a new matter. With `text` the first turn is
 * recorded here too and runs in the server, so the person may leave at once;
 * without it the matter is empty and the first message follows (after files).
 */
export async function POST(request: Request) {
  const ctx = await context();
  if (ctx instanceof Response) return ctx;
  const allowed = limits.matterCreate.check(callerKey(request, `matter-create:${ctx.sub}`));
  if (!allowed.allowed) return tooMany(allowed);
  const parsed = Create.safeParse(await body(request));
  if (!parsed.success) return json({ error: "bad_request" }, 400);
  // The person's account name is a word to hide from the model, sealed with
  // the matter like every other one. The participant row only ever holds a
  // role-shaped pseudonym, so the database in the clear names nobody.
  const hide = wordsToHide(ctx.name, parsed.data.hide);
  const id = await createMatter(ctx.db, ctx.master, {
    ownerSub: ctx.sub,
    jurisdiction: parsed.data.jurisdiction ?? null,
    core: { title: parsed.data.title ?? DEFAULT_TITLE, summary: "", area: "", facts: [], hide, workflow: parsed.data.workflow },
  });
  if (!parsed.data.text) return json({ id }, 201);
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
  // The matter exists either way; a turn that could not start is said, and the person sends again from the matter.
  return json({ id, turn: outcome.ok ? outcome.turn : null, error: outcome.ok ? undefined : outcome.error }, 201);
}
