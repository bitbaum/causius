import { callerKey, limits, tooMany } from "@/lib/limits";
import { CredentialInput, ownHelper, StatedCredentialInput, stateCredential, submitCredential } from "@/lib/helpers/store";
import { body, context, guarded, json } from "@/lib/matters/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * POST /api/helper/credentials — list a credential. A bar admission comes with
 * its register evidence (sealed) and waits for a reviewer; any other kind is
 * stated and shown as such at once.
 */
export async function POST(request: Request) {
  const ctx = await context();
  if (ctx instanceof Response) return ctx;
  const allowed = limits.helperWrite.check(callerKey(request, `helper:${ctx.sub}`));
  if (!allowed.allowed) return tooMany(allowed);
  const raw = (await body(request)) as { kind?: unknown } | null;
  const stated = raw?.kind !== undefined && raw.kind !== "bar_admission";
  const parsed = stated ? StatedCredentialInput.safeParse(raw) : CredentialInput.safeParse(raw);
  if (!parsed.success) return json({ error: "bad_request", issues: parsed.error.issues.map((i) => i.path.join(".")) }, 400);
  return guarded(async () => {
    if (stated) await stateCredential(ctx.db, ctx.master, ctx.sub, parsed.data as StatedCredentialInput);
    else await submitCredential(ctx.db, ctx.master, ctx.sub, parsed.data as CredentialInput);
    return json({ helper: await ownHelper(ctx.db, ctx.sub) }, 201);
  });
}
