import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { MattersHome } from "@/components/matters/MattersHome";
import { EntryLinks } from "@/components/site/EntryLinks";
import { ComplianceNotice } from "@/components/site/ComplianceNotice";
import { btnQuiet, card, link, shell } from "@/components/ui";
import { Link } from "@/i18n/navigation";
import { toLocale } from "@/i18n/routing";
import { auth } from "@/lib/auth";
import { JURISDICTION_GROUPS } from "@/lib/jurisdictions";
import { ROUTES } from "@/lib/routes";
import { workflowById } from "@/lib/workflows";

type Params = { params: Promise<{ locale: string }> };
type Props = Params & { searchParams: Promise<{ workflow?: string; in?: string }> };

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const t = await getTranslations({ locale: toLocale((await params).locale), namespace: "Matters" });
  return { title: t("title") };
}

export default async function MattersPage({ params, searchParams }: Props) {
  const locale = toLocale((await params).locale);
  setRequestLocale(locale);
  const t = await getTranslations("Matters");
  const nav = await getTranslations("MegaNav");
  const session = await auth();
  const { workflow, in: place } = await searchParams;
  const where = place && JURISDICTION_GROUPS.some((g) => g.codes.includes(place)) ? place : undefined;
  const query = new URLSearchParams({
    ...(workflowById(workflow) ? { workflow: workflow! } : {}),
    ...(where ? { in: where } : {}),
  }).toString();
  const from = query ? `${ROUTES.matters}?${query}` : ROUTES.matters;

  return (
    <main className={`${shell} py-section-tight`}>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="kicker">{t("kicker")}</div>
          <h1 className="headline mt-5 text-4xl sm:text-5xl lg:text-6xl">{t("title")}</h1>
          <p className="mt-6 max-w-2xl text-lg text-fg-secondary">{t("lead")}</p>
          <ComplianceNotice screen="matters" />
        </div>
        {session?.actorId && (
          <nav aria-label={nav("groups.product")} className="flex flex-wrap gap-2">
            <Link href={ROUTES.settlement} className={btnQuiet}>
              {nav("items.settlement.title")}
            </Link>
            <Link href={ROUTES.clause} className={btnQuiet}>
              {nav("items.clause.title")}
            </Link>
            <Link href={ROUTES.account} className={btnQuiet}>
              {nav("profileHub")}
            </Link>
            <Link href={ROUTES.helperDesk} className={btnQuiet}>
              {nav("items.helperDesk.title")}
            </Link>
          </nav>
        )}
      </div>

      <div className="mt-10">
        {session?.actorId ? (
          <MattersHome workflow={workflow} jurisdiction={where} />
        ) : (
          <div className={`${card} grid gap-4 sm:p-8`}>
            <h2 className="text-2xl font-semibold tracking-tight">{t("signInTitle")}</h2>
            <p className="max-w-prose text-sm leading-relaxed text-fg-secondary">{t("signInLead")}</p>
            <EntryLinks from={from} />
            <p className="flex flex-wrap gap-x-6 text-sm">
              <Link href={ROUTES.newCase} className={`${link} inline-flex min-h-11 items-center`}>
                {t("quickCheckSignedOut")}
              </Link>
              <Link href={ROUTES.settlement} className={`${link} inline-flex min-h-11 items-center`}>
                {nav("items.settlement.title")}
              </Link>
            </p>
          </div>
        )}
      </div>
    </main>
  );
}
