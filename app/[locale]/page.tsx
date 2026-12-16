import { getLocale, getTranslations, setRequestLocale } from "next-intl/server";
import { MatterDemo } from "@/components/home/MatterDemo";
import { Markets } from "@/components/home/Markets";
import { PrivacyFlow } from "@/components/home/PrivacyFlow";
import { btnQuiet, card } from "@/components/ui";
import { Link } from "@/i18n/navigation";
import { toLocale } from "@/i18n/routing";
import { PoliceContactLink } from "@/lib/police-contact/HomeLink";
import { jurisdictionLabel, MARKETS } from "@/lib/jurisdictions";
import { loadSolonCoverage } from "@/lib/law/solon";
import { EXTERNAL, ROUTES } from "@/lib/routes";

/**
 * The front door: clear dual entry (AI Settlement + Quick Letter Check),
 * dedicated audience doors for Clients & Founders and Lawyers, Firms & Mediators,
 * the privacy architecture, live Solon statute coverage, and people in the loop.
 *
 * Word count is held under 360 words in `lib/copy-budget.test.ts`.
 */
export default async function Home({ params }: { params: Promise<{ locale: string }> }) {
  setRequestLocale(toLocale((await params).locale));
  const t = await getTranslations("Home");
  const nav = await getTranslations("MegaNav");
  const locale = await getLocale();
  const solon = await loadSolonCoverage();
  const headline = (key: string) => (
    <>
      {t(`${key}.title`)} <em>{t(`${key}.titleEm`)}</em>
    </>
  );

  return (
    <main>
      <section className="public-backdrop border-b border-border-subtle">
        <div className="section-shell grid gap-12 py-section-tight lg:grid-cols-[1.15fr_1fr] lg:items-center lg:gap-16">
          <div className="rise">
            <p className="kicker">{MARKETS.map((m) => jurisdictionLabel(m.code, locale)).join(" · ")}</p>
            <h1 className="headline mt-5 text-5xl sm:text-6xl lg:text-7xl">{headline("hero")}</h1>
            <p className="mt-7 max-w-lede text-lg text-fg-primary sm:text-xl">{t("hero.lede")}</p>
            <div className="mt-10 flex flex-wrap items-center gap-3">
              <Link href={ROUTES.settlement} className="btn-frame-accent">
                {nav("items.settlement.title")}
              </Link>
              <Link href={ROUTES.newCase} className="btn-secondary">
                {t("hero.quick")}
              </Link>
            </div>
            <p className="mt-4 flex flex-wrap gap-x-5 gap-y-1 text-sm text-fg-tertiary">
              <span>{t("hero.noAccount")}</span>
              <Link href={ROUTES.clause} className="text-link">
                {nav("items.clause.title")}
              </Link>
              <Link href={ROUTES.matters} className="text-link">
                {t("hero.open")}
              </Link>
              <PoliceContactLink locale={locale} />
            </p>
          </div>
          <div className="rise">
            <MatterDemo />
          </div>
        </div>
      </section>

      <section className="section-shell py-14">
        <div className="grid gap-6 md:grid-cols-2">
          <article className={`${card} bg-surface-public flex flex-col justify-between gap-5`}>
            <div>
              <span className="kicker">{nav("groups.solutions")}</span>
              <h2 className="headline mt-2 text-2xl sm:text-3xl">{nav("items.forClients.title")}</h2>
              <p className="mt-3 text-sm leading-relaxed text-fg-secondary">
                {nav("items.forClients.desc")}
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Link href={ROUTES.forClients} className={btnQuiet}>
                {nav("items.forClients.title")} &rarr;
              </Link>
              <Link href={ROUTES.settlement} className={btnQuiet}>
                {nav("items.settlement.title")}
              </Link>
            </div>
          </article>

          <article className={`${card} bg-surface-public flex flex-col justify-between gap-5`}>
            <div>
              <span className="kicker">{nav("groups.solutions")}</span>
              <h2 className="headline mt-2 text-2xl sm:text-3xl">{nav("items.forLawyers.title")}</h2>
              <p className="mt-3 text-sm leading-relaxed text-fg-secondary">
                {nav("items.forLawyers.desc")}
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Link href={ROUTES.forLawyers} className={btnQuiet}>
                {nav("items.forLawyers.title")} &rarr;
              </Link>
              <Link href={ROUTES.helperDesk} className={btnQuiet}>
                {nav("items.helperDesk.title")}
              </Link>
            </div>
          </article>
        </div>
      </section>

      <section className="border-y border-border-subtle bg-surface-public py-section-tight">
        <div className="section-shell">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <h2 className="headline max-w-3xl text-4xl sm:text-5xl">{headline("privacy")}</h2>
            <Link href={ROUTES.security} className="text-link inline-flex min-h-11 items-center text-sm">
              {t("privacy.cta")}
            </Link>
          </div>
          <div className="mt-10">
            <PrivacyFlow />
          </div>
          <p className="mt-6 text-fg-secondary">{t("privacy.sealed")}</p>
        </div>
      </section>

      <section className="py-section-tight">
        <div className="section-shell grid gap-12 lg:grid-cols-2">
          <div>
            <h2 className="headline text-3xl sm:text-4xl">{t("where.title")}</h2>
            <p className="mt-4 text-fg-secondary">{t("where.scope")}</p>
            {solon && (
              <p className="mt-4 text-sm text-fg-secondary">
                <a
                  href={EXTERNAL.solon}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-link"
                >
                  Solon ({solon.totalActs.toLocaleString("en-US")} · {solon.authoritiesWithText}) ↗
                </a>
              </p>
            )}
            <div className="mt-8">
              <Markets />
            </div>
          </div>
          <div>
            <h2 className="headline text-3xl sm:text-4xl">{t("help.title")}</h2>
            <ul className="mt-8 grid gap-4 text-fg-secondary">
              <li className="border-l-2 border-border-strong pl-4">{t("help.assistant")}</li>
              <li className="border-l-2 border-accent pl-4">{t("help.lawyer")}</li>
            </ul>
            <p className="mt-6 flex flex-wrap gap-x-6">
              <Link href={ROUTES.helpers} className="text-link inline-flex min-h-11 items-center">
                {t("help.directory")}
              </Link>
              <Link href={ROUTES.forLawyers} className="text-link inline-flex min-h-11 items-center">
                {nav("items.forLawyers.title")}
              </Link>
            </p>
          </div>
        </div>
      </section>
    </main>
  );
}
