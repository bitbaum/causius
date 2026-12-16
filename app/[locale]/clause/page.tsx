import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { ClauseBuilder } from "@/components/ClauseBuilder";
import { toLocale } from "@/i18n/routing";

type Params = { params: Promise<{ locale: string }> };

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const t = await getTranslations({ locale: toLocale((await params).locale), namespace: "Clause" });
  return { title: t("metaTitle"), description: t("metaDescription") };
}

const STEPS = ["s1", "s2", "s3"] as const;

export default async function ClausePage({ params }: Params) {
  setRequestLocale(toLocale((await params).locale));
  const t = await getTranslations("Clause");

  return (
    <main>
      <section className="section-shell pb-12 pt-section-tight">
        <div className="kicker">{t("kicker")}</div>
        <h1 className="headline-caps mt-5 max-w-4xl text-4xl sm:text-6xl">{t("title")}</h1>
        <p className="mt-6 max-w-2xl text-lg text-fg-secondary">{t("lede")}</p>
      </section>

      <section className="section-shell border-t border-border-subtle py-12">
        <ClauseBuilder />
      </section>

      <section className="border-t border-border-subtle bg-surface-public py-section-tight">
        <div className="section-shell">
          <div className="kicker">{t("how.kicker")}</div>
          <h2 className="headline-caps mt-4 max-w-3xl text-3xl sm:text-4xl">{t("how.title")}</h2>
          <ol className="mt-10 divide-y divide-border-subtle border-y border-border-subtle">
            {STEPS.map((step, i) => (
              <li key={step} className="grid gap-3 py-6 md:grid-cols-[4rem_16rem_1fr] md:gap-8">
                <span className="font-mono text-sm text-fg-tertiary">0{i + 1}</span>
                <span className="font-semibold text-fg-primary">{t(`how.${step}.title`)}</span>
                <p className="text-sm leading-relaxed text-fg-secondary">{t(`how.${step}.body`)}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>
    </main>
  );
}
