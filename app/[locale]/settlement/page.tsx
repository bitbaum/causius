import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { ComplianceNotice } from "@/components/site/ComplianceNotice";
import { SettlementWorkbench } from "@/components/SettlementWorkbench";
import { toLocale } from "@/i18n/routing";

type Params = { params: Promise<{ locale: string }> };

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const t = await getTranslations({ locale: toLocale((await params).locale), namespace: "Settlement" });
  return { title: t("metaTitle"), description: t("metaDescription") };
}

export default async function SettlementPage({ params }: Params) {
  setRequestLocale(toLocale((await params).locale));
  const t = await getTranslations("Settlement");

  return (
    <main>
      <section className="section-shell pb-12 pt-section-tight">
        <div className="kicker">{t("kicker")}</div>
        <h1 className="headline-caps mt-5 max-w-4xl text-4xl sm:text-6xl">{t("title")}</h1>
        <p className="mt-6 max-w-2xl text-lg text-fg-secondary">{t("lede")}</p>
        <ComplianceNotice screen="settlement" />
      </section>

      <section className="section-shell border-t border-border-subtle py-12">
        <SettlementWorkbench />
      </section>
    </main>
  );
}
