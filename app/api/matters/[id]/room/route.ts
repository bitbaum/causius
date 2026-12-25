import { getTranslations } from "next-intl/server";
import { conventionalFrom, sendMail } from "@bitbaum/mail-kit";
import { z } from "zod";
import { locales } from "@/i18n/routing";
import { callerKey, limits, tooMany } from "@/lib/limits";
import { inviteToRoom, removeRoomInvite } from "@/lib/matters/case-space";
import { body, context, guarded, json } from "@/lib/matters/http";
import { caseSpaceEnabled } from "@/lib/matters/room-policy";
import { ROUTES } from "@/lib/routes";
import { SITE } from "@/lib/site";

type Params = { params: Promise<{ id: string }> };
const Invite = z.object({
  target: z.union([z.object({ email: z.string().trim().max(254).pipe(z.email()) }), z.object({ helperId: z.uuid() })]),
  consent: z.boolean(),
  locale: z.enum(locales),
  observer: z.boolean().optional(),
});

export async function POST(request: Request, { params }: Params) {
  if (!caseSpaceEnabled()) return json({ error: "not_found" }, 404);
  const ctx = await context();
  if (ctx instanceof Response) return ctx;
  const allowed = limits.engage.check(callerKey(request, `room:${ctx.sub}`));
  if (!allowed.allowed) return tooMany(allowed);
  const parsed = Invite.safeParse(await body(request));
  if (!parsed.success) return json({ error: "bad_request" }, 400);
  const { id } = await params;
  return guarded(async () => {
    const invite = await inviteToRoom(ctx.db, id, ctx.sub, parsed.data);
    if (!invite) return json({ error: "not_found" }, 404);
    const { locale } = parsed.data;
    const url = new URL(`/${locale}${ROUTES.roomInvite(invite.id)}`, SITE.url);
    const t = await getTranslations({ locale, namespace: "CaseSpace" });
    const result = await sendMail({
      from: conventionalFrom(SITE.title),
      to: invite.email,
      subject: t("emailSubject", { site: SITE.title }),
      text: `${t("emailBody", { site: SITE.title })}\n\n${url.href}`,
    }, { idempotencyKey: `matter-invite-${invite.id}` });
    return json({ inviteId: invite.id, sent: result.sent }, 201);
  });
}

export async function DELETE(request: Request, { params }: Params) {
  if (!caseSpaceEnabled()) return json({ error: "not_found" }, 404);
  const ctx = await context();
  if (ctx instanceof Response) return ctx;
  const parsed = z.object({ inviteId: z.uuid() }).safeParse(await body(request));
  if (!parsed.success) return json({ error: "bad_request" }, 400);
  const gone = await removeRoomInvite(ctx.db, (await params).id, parsed.data.inviteId, ctx.sub);
  return gone ? json({ ok: true }) : json({ error: "not_found" }, 404);
}
