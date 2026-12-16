import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { btnPrimary, btnQuiet, card } from "@/components/ui";
import { Link } from "@/i18n/navigation";
import { toLocale } from "@/i18n/routing";
import { loadSolonCoverage } from "@/lib/law/solon";
import { EXTERNAL, ROUTES } from "@/lib/routes";

type Params = { params: Promise<{ locale: string }> };

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const t = await getTranslations({ locale: toLocale((await params).locale), namespace: "ForClients" });
  return { title: t("metaTitle"), description: t("metaDescription") };
}

const PATHS = ["settlement", "letters", "collaborate"] as const;
const DAY = ["morning", "workday", "evening"] as const;

export default async function ForClientsPage({ params }: Params) {
  setRequestLocale(toLocale((await params).locale));
  const t = await getTranslations("ForClients");
  const solon = await loadSolonCoverage();

  return (
    <main>
      <section className="section-shell pb-14 pt-section-tight">
        <div className="kicker">{t("kicker")}</div>
        <h1 className="headline-caps mt-5 max-w-4xl text-4xl sm:text-6xl">{t("title")}</h1>
        <p className="mt-6 max-w-2xl text-lg text-fg-secondary">{t("lede")}</p>
        <div className="mt-8 flex flex-wrap gap-3">
          <Link href={ROUTES.settlement} className={btnPrimary}>
            {t("ctaSettlement")}
          </Link>
          <Link href={ROUTES.newCase} className={btnQuiet}>
            {t("ctaLetter")}
          </Link>
          <Link href={ROUTES.matters} className={btnQuiet}>
            {t("ctaPortal")}
          </Link>
        </div>
      </section>

      <section className="border-y border-border-subtle bg-surface-public py-14">
        <div className="section-shell">
          <div className="kicker">{t("paths.kicker")}</div>
          <h2 className="headline-caps mt-4 max-w-3xl text-3xl sm:text-4xl">{t("paths.title")}</h2>
          <div className="mt-10 grid gap-6 lg:grid-cols-3">
            {PATHS.map((key, i) => (
              <article key={key} className={`${card} flex flex-col justify-between gap-5 bg-surface-overlay`}>
                <div>
                  <span className="font-mono text-xs text-fg-tertiary">0{i + 1}</span>
                  <h3 className="mt-2 text-xl font-semibold text-fg-primary">{t(`paths.${key}.title`)}</h3>
                  <p className="mt-3 text-sm leading-relaxed text-fg-secondary">{t(`paths.${key}.body`)}</p>
                </div>
                <div>
                  <Link
                    href={key === "settlement" ? ROUTES.settlement : key === "letters" ? ROUTES.newCase : ROUTES.helpers}
                    className={btnQuiet}
                  >
                    {t(`paths.${key}.cta`)}
                  </Link>
                </div>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section className="section-shell py-14">
        <div className="kicker">{t("day.kicker")}</div>
        <h2 className="headline-caps mt-4 max-w-3xl text-3xl sm:text-4xl">{t("day.title")}</h2>
        <ol className="mt-10 divide-y divide-border-subtle border-y border-border-subtle">
          {DAY.map((slot, i) => (
            <li key={slot} className="grid gap-3 py-6 md:grid-cols-[4rem_14rem_1fr] md:gap-8">
              <span className="font-mono text-sm text-fg-tertiary">0{i + 1}</span>
              <span className="font-semibold text-fg-primary">{t(`day.${slot}.when`)}</span>
              <p className="text-sm leading-relaxed text-fg-secondary">{t(`day.${slot}.body`)}</p>
            </li>
          ))}
        </ol>
      </section>

      <section className="border-t border-border-subtle bg-surface-public py-14">
        <div className="section-shell grid gap-6 lg:grid-cols-[2fr_1fr] lg:items-center">
          <div>
            <div className="kicker">{t("solon.kicker")}</div>
            <h2 className="headline mt-3 text-2xl sm:text-3xl">{t("solon.title")}</h2>
            <p className="mt-3 max-w-copy text-sm leading-relaxed text-fg-secondary">
              {solon
                ? t("solon.liveBody", {
                    acts: solon.totalActs.toLocaleString("en-US"),
                    authorities: solon.authoritiesWithText,
                  })
                : t("solon.fallbackBody")}
            </p>
          </div>
          <div className="flex flex-wrap gap-3 lg:justify-end">
            <a
              href={EXTERNAL.solon}
              target="_blank"
              rel="noopener noreferrer"
              className={btnQuiet}
            >
              {t("solon.cta")} ↗
            </a>
            <Link href={ROUTES.clause} className={btnPrimary}>
              {t("solon.clauseCta")}
            </Link>
          </div>
        </div>
      </section>
    </main>
  );
}
