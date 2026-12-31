import type { Metadata } from "next";
import "@bitbaum/adminkit/styles.css";
import "@bitbaum/chartkit/styles.css";
import { mayOpen, screenOf } from "@bitbaum/adminkit";
import { BackOfficeFrame, type LinkLike } from "@bitbaum/adminkit/react";
import { notFound } from "next/navigation";
import { setRequestLocale } from "next-intl/server";
import type { ReactNode } from "react";
import { ComplianceScreen } from "@/components/admin/ComplianceScreen";
import { MarketingScreen, PipelineScreen } from "@/components/admin/GrowthScreens";
import { MoneyScreen, SpendScreen } from "@/components/admin/MoneyScreens";
import { HealthScreen, NumbersScreen, OverviewScreen } from "@/components/admin/OfficeScreens";
import { shell } from "@/components/ui";
import { Link } from "@/i18n/navigation";
import { toLocale } from "@/i18n/routing";
import { office } from "@/lib/admin/office";
import { isOwner } from "@/lib/admin/owner";
import { getSession } from "@/lib/auth";
import { dbConfigured } from "@/lib/db";
import { ROUTES } from "@/lib/routes";
import { createProspect, recordGrowth, saveMoneyPolicy } from "./actions";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Back office", robots: { index: false } };

type Props = {
  params: Promise<{ locale: string; screen?: string[] }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

/**
 * The owner's back office (@bitbaum/adminkit). Everybody else gets 404 on every
 * address under it, signed in or not, so nobody learns that it is here. In
 * English, like Heidi's: one person reads it.
 */
export default async function Manage({ params, searchParams }: Props) {
  const { locale: raw, screen: segments } = await params;
  const locale = toLocale(raw);
  setRequestLocale(locale);
  const session = dbConfigured() ? await getSession() : null;
  const screen = screenOf(segments);
  if (!session || !isOwner(session.user) || !screen || !mayOpen(office, screen, "admin")) notFound();

  const from = session.user.name || null;
  const screens: Record<string, () => ReactNode> = {
    overview: () => <OverviewScreen from={from} />,
    health: () => <HealthScreen />,
    money: () => <MoneyScreen />,
    numbers: () => <NumbersScreen />,
    spend: async () => <SpendScreen search={await searchParams} save={saveMoneyPolicy.bind(null, locale)} />,
    sales: () => <PipelineScreen segment="sales" from={from} locale={locale} create={createProspect} record={recordGrowth.bind(null, locale, "sales")} />,
    partners: () => <PipelineScreen segment="partners" from={from} locale={locale} create={createProspect} record={recordGrowth.bind(null, locale, "partners")} />,
    marketing: () => <MarketingScreen record={recordGrowth.bind(null, locale, "marketing")} />,
    compliance: () => <ComplianceScreen />,
  };
  return (
    <main className={shell}>
      <BackOfficeFrame office={office} current={screen} role="admin" base={ROUTES.manage} lang="en" Link={Link as LinkLike}>
        {await screens[screen]()}
      </BackOfficeFrame>
    </main>
  );
}
