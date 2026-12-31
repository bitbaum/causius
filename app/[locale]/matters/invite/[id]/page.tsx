import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { z } from "zod";
import { RoomInviteAcceptance } from "@/components/matters/CaseSpace";
import { EntryLinks } from "@/components/site/EntryLinks";
import { ComplianceNotice } from "@/components/site/ComplianceNotice";
import { shell } from "@/components/ui";
import { toLocale } from "@/i18n/routing";
import { auth } from "@/lib/auth";
import { dbConfigured, getDb } from "@/lib/db";
import { previewRoomInvite } from "@/lib/matters/case-space";
import { caseSpaceEnabled } from "@/lib/matters/room-policy";
import { ROUTES } from "@/lib/routes";

export const metadata: Metadata = { robots: { index: false }, referrer: "no-referrer" };

export default async function RoomInvitePage({ params }: { params: Promise<{ locale: string; id: string }> }) {
  const { locale: raw, id } = await params;
  if (!caseSpaceEnabled() || !z.uuid().safeParse(id).success || !dbConfigured()) notFound();
  setRequestLocale(toLocale(raw));
  const session = await auth();
  const t = await getTranslations("CaseSpace");
  if (!session) {
    return (
      <main className={`${shell} grid gap-4 py-10`}>
        <h1 className="headline text-3xl">{t("invitation")}</h1>
        <p>{t("signIn")}</p>
        <ComplianceNotice screen="matters/invite/[id]" className="" />
        <EntryLinks from={ROUTES.roomInvite(id)} />
      </main>
    );
  }
  const invite = await previewRoomInvite(getDb(), id, session.actorId);
  if (!invite) notFound();
  return (
    <main className={`${shell} py-10`}>
      <RoomInviteAcceptance id={id} role={invite.role} badge={invite.badge} />
      <ComplianceNotice screen="matters/invite/[id]" className="mt-8" />
    </main>
  );
}
