import { callerKey, limits, tooMany } from "@/lib/limits";
import { changeContact, ContactChange } from "@/lib/matters/contacts";
import { body, context, json } from "@/lib/matters/http";
import { caseSpaceEnabled } from "@/lib/matters/room-policy";

type Params = { params: Promise<{ id: string }> };
const STATUS = { ok: 200, bad_request: 400, not_allowed: 403, not_found: 404 } as const;

/** POST /api/matters/:id/contacts: write down a contact with someone outside the room, correct it, hide it, or ask about it. */
export async function POST(request: Request, { params }: Params) {
  if (!caseSpaceEnabled()) return json({ error: "not_found" }, 404);
  const ctx = await context();
  if (ctx instanceof Response) return ctx;
  const allowed = limits.helperWrite.check(callerKey(request, `contacts:${ctx.sub}`));
  if (!allowed.allowed) return tooMany(allowed);
  const parsed = ContactChange.safeParse(await body(request));
  if (!parsed.success) return json({ error: "bad_request" }, 400);
  const result = await changeContact(ctx.db, ctx.master, (await params).id, ctx.sub, parsed.data);
  return json(result === "ok" ? { ok: true } : { error: result }, STATUS[result]);
}
