import { notFound } from "next/navigation";
import { z } from "zod";
import { encryptionConfigured, masterKey } from "@/lib/crypto";
import { dbConfigured, getDb } from "@/lib/db";
import { publicHelper } from "@/lib/helpers/store";
import { caseSpaceEnabled } from "@/lib/matters/room-policy";
import { openMatter } from "@/lib/matters/store";
import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { MatterWorkspace } from "@/components/matters/MatterWorkspace";
import { card, shell } from "@/components/ui";
import { toLocale } from "@/i18n/routing";
import { auth } from "@/lib/auth";
import { ComplianceNotice } from "@/components/site/ComplianceNotice";
import { EntryLinks } from "@/components/site/EntryLinks";
import { ROUTES } from "@/lib/routes";

type Params = { params: Promise<{ locale: string; id: string }>; searchParams: Promise<{ advisor?: string }> };

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const t = await getTranslations({ locale: toLocale((await params).locale), namespace: "Matter" });
  // The matter's own title is never put in <title>: it would sit in browser
  // history and tab lists on shared computers.
  return { title: t("pageTitle"), robots: { index: false } };
}

export default async function MatterPage({ params, searchParams }: Params) {
  const { locale: raw, id } = await params;
  const locale = toLocale(raw);
  setRequestLocale(locale);
  const session = await auth();
  const t = await getTranslations("Matters");
  let selectedHelper: { id: string; name: string } | undefined;
  if (caseSpaceEnabled() && session && dbConfigured() && encryptionConfigured()) {
    const db = getDb();
    const m = await openMatter(db, masterKey(), id, session.actorId);
    if (!m) notFound();
    const { advisor } = await searchParams;
    if (m.role === "owner" && z.uuid().safeParse(advisor).success) {
      const profile = await publicHelper(db, advisor!);
      if (profile) selectedHelper = { id: profile.id, name: profile.name };
    }
  }

  return (
    <main className={`${shell} py-8 sm:py-12`}>
      {session?.actorId ? (
        <MatterWorkspace id={id} me={session.actorId} selectedHelper={selectedHelper} />
      ) : (
        <div className={`${card} grid gap-4 sm:p-8`}>
          <h1 className="text-2xl font-semibold tracking-tight">{t("signInTitle")}</h1>
          <EntryLinks from={ROUTES.matterById(id)} />
        </div>
      )}
      <ComplianceNotice screen="matters/[id]" className="mt-8" />
    </main>
  );
}
