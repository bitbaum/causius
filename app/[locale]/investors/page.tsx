import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { btnPrimary, btnQuiet, card } from "@/components/ui";
import { Link } from "@/i18n/navigation";
import { toLocale } from "@/i18n/routing";
import { INVESTOR_SECTIONS, investorMetrics, METRICS_READ_ON } from "@/lib/investors";
import { loadSolonCoverage } from "@/lib/law/solon";
import { ROUTES } from "@/lib/routes";

type Params = { params: Promise<{ locale: string }> };

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const t = await getTranslations({ locale: toLocale((await params).locale), namespace: "Investors" });
  return { title: t("metaTitle"), description: t("metaDescription") };
}

export default async function InvestorsPage({ params }: Params) {
  setRequestLocale(toLocale((await params).locale));
  const t = await getTranslations("Investors");
  const metrics = investorMetrics(await loadSolonCoverage());

  return (
    <main>
      <section className="section-shell pb-12 pt-section-tight">
        <div className="kicker">{t("kicker")}</div>
        <h1 className="headline-caps mt-5 max-w-4xl text-4xl sm:text-6xl">{t("title")}</h1>
        <p className="mt-6 max-w-2xl text-lg text-fg-secondary">{t("lede")}</p>
        <div className="mt-8 flex flex-wrap gap-3">
          <Link href={ROUTES.settlement} className={btnPrimary}>
            {t("ctaSettlement")}
          </Link>
          <Link href={ROUTES.clause} className={btnQuiet}>
            {t("ctaClause")}
          </Link>
        </div>
      </section>

      <section className="border-y border-border-subtle bg-surface-public py-12" lang="en">
        <div className="section-shell">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="kicker">{t("metricsTitle")}</h2>
            <span className="font-mono text-xs text-fg-tertiary">
              {t("metricsDate", { date: METRICS_READ_ON })}
            </span>
          </div>
          <dl className="mt-6 divide-y divide-border-subtle border-y border-border-subtle">
            {metrics.map((m) => (
              <div key={m.label} className="grid gap-2 py-4 md:grid-cols-[16rem_1fr_16rem] md:gap-6">
                <dt className="text-sm font-medium text-fg-primary">{m.label}</dt>
                <dd className="text-sm text-fg-secondary">{m.value}</dd>
                <dd className="font-mono text-xs text-fg-tertiary md:text-right">
                  {!m.links
                    ? m.verify
                    : m.links.map((href) =>
                        href.startsWith("/") ? (
                          <Link key={href} href={href} className="text-link block break-all">
                            {href}
                          </Link>
                        ) : (
                          <a key={href} href={href} className="text-link block break-all">
                            {href.replace("https://", "")}
                          </a>
                        ),
                      )}
                </dd>
              </div>
            ))}
          </dl>
        </div>
      </section>

      <section className="section-shell grid gap-10 py-14" lang="en">
        {INVESTOR_SECTIONS.map((section, idx) => (
          <article key={section.id} className={`${card} grid gap-4`}>
            <div className="flex items-baseline gap-3">
              <span className="font-mono text-xs text-fg-tertiary">0{idx + 1}</span>
              <h2 className="text-xl font-semibold text-fg-primary sm:text-2xl">{section.title}</h2>
            </div>
            <div className="grid max-w-copy gap-4 text-sm leading-relaxed text-fg-secondary sm:text-base">
              {section.body.map((paragraph, pIdx) => (
                <p key={pIdx}>{paragraph}</p>
              ))}
            </div>
            {section.links && section.links.length > 0 && (
              <div className="mt-2 flex flex-wrap gap-3">
                {section.links.map((item) => (
                  <Link key={item.href} href={item.href} className={btnQuiet}>
                    {item.label}
                  </Link>
                ))}
              </div>
            )}
          </article>
        ))}
      </section>
    </main>
  );
}
