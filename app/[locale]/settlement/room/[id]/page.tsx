import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { ComplianceNotice } from "@/components/site/ComplianceNotice";
import { SettlementRoomView } from "@/components/SettlementRoomView";
import { toLocale } from "@/i18n/routing";

type Params = { params: Promise<{ locale: string; id: string }> };

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const t = await getTranslations({ locale: toLocale((await params).locale), namespace: "SettlementRoom" });
  return { title: t("metaTitle"), description: t("metaDescription") };
}

export default async function SettlementRoomPage({ params }: Params) {
  const { locale, id } = await params;
  setRequestLocale(toLocale(locale));
  const t = await getTranslations("SettlementRoom");

  return (
    <main>
      <section className="section-shell pb-10 pt-section-tight">
        <div className="kicker">{t("kicker")}</div>
        <h1 className="headline-caps mt-4 max-w-4xl text-3xl sm:text-5xl">{t("title")}</h1>
        <ComplianceNotice screen="settlement/room/[id]" />
      </section>

      <section className="section-shell border-t border-border-subtle py-10">
        <SettlementRoomView roomId={id} />
      </section>
    </main>
  );
}
