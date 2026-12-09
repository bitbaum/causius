import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { btnPrimary, btnQuiet, card } from "@/components/ui";
import { Link } from "@/i18n/navigation";
import { toLocale } from "@/i18n/routing";
import { loadSolonCoverage } from "@/lib/law/solon";
import { EXTERNAL, ROUTES } from "@/lib/routes";

type Params = { params: Promise<{ locale: string }> };

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const t = await getTranslations({ locale: toLocale((await params).locale), namespace: "ForLawyers" });
  return { title: t("metaTitle"), description: t("metaDescription") };
}

const PILLARS = ["intake", "sharedRoom", "credentials", "solonLaw"] as const;
const WORKFLOW = ["w1", "w2", "w3", "w4"] as const;

export default async function ForLawyersPage({ params }: Params) {
  setRequestLocale(toLocale((await params).locale));
  const t = await getTranslations("ForLawyers");
  const solon = await loadSolonCoverage();

  return (
    <main>
      <section className="section-shell pb-14 pt-section-tight">
        <div className="kicker">{t("kicker")}</div>
        <h1 className="headline-caps mt-5 max-w-4xl text-4xl sm:text-6xl">{t("title")}</h1>
        <p className="mt-6 max-w-2xl text-lg text-fg-secondary">{t("lede")}</p>
        <div className="mt-8 flex flex-wrap gap-3">
          <Link href={ROUTES.helperDesk} className={btnPrimary}>
            {t("ctaList")}
          </Link>
          <Link href={ROUTES.helpers} className={btnQuiet}>
            {t("ctaDirectory")}
          </Link>
          <Link href={ROUTES.settlement} className={btnQuiet}>
            {t("ctaSettlement")}
          </Link>
        </div>
      </section>

      <section className="border-y border-border-subtle bg-surface-public py-14">
        <div className="section-shell">
          <div className="kicker">{t("pillars.kicker")}</div>
          <h2 className="headline-caps mt-4 max-w-3xl text-3xl sm:text-4xl">{t("pillars.title")}</h2>
          <div className="mt-10 grid gap-6 md:grid-cols-2">
            {PILLARS.map((key, i) => (
              <article key={key} className={`${card} bg-surface-overlay grid gap-3`}>
                <span className="font-mono text-xs text-fg-tertiary">0{i + 1}</span>
                <h3 className="text-xl font-semibold text-fg-primary">{t(`pillars.${key}.title`)}</h3>
                <p className="text-sm leading-relaxed text-fg-secondary">{t(`pillars.${key}.body`)}</p>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section className="section-shell py-14">
        <div className="kicker">{t("collab.kicker")}</div>
        <h2 className="headline-caps mt-4 max-w-3xl text-3xl sm:text-4xl">{t("collab.title")}</h2>
        <p className="mt-4 max-w-copy text-sm leading-relaxed text-fg-secondary">{t("collab.lead")}</p>
        <ol className="mt-10 divide-y divide-border-subtle border-y border-border-subtle">
          {WORKFLOW.map((step, i) => (
            <li key={step} className="grid gap-3 py-6 md:grid-cols-[4rem_16rem_1fr] md:gap-8">
              <span className="font-mono text-sm text-fg-tertiary">0{i + 1}</span>
              <span className="font-semibold text-fg-primary">{t(`collab.${step}.title`)}</span>
              <p className="text-sm leading-relaxed text-fg-secondary">{t(`collab.${step}.body`)}</p>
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
            {solon && solon.featured.length > 0 && (
              <ul className="mt-4 flex flex-wrap gap-2 font-mono text-xs text-fg-secondary">
                {solon.featured.map((a) => (
                  <li key={a.key} className="rounded-control border border-border px-2.5 py-1">
                    {a.name}: {a.withText.toLocaleString("en-US")}
                  </li>
                ))}
              </ul>
            )}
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
            <Link href={ROUTES.helperDesk} className={btnPrimary}>
              {t("ctaList")}
            </Link>
          </div>
        </div>
      </section>
    </main>
  );
}
