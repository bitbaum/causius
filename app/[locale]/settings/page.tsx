import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { ProfilePrivacyCard } from "@/components/account/ProfilePrivacyCard";
import { OwnModelSettings } from "@/components/OwnModelSettings";
import { shell } from "@/components/ui";
import { toLocale } from "@/i18n/routing";

type Params = { params: Promise<{ locale: string }> };

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale: toLocale(locale), namespace: "Settings" });
  return { title: t("metaTitle"), description: t("metaDescription") };
}

export default async function SettingsPage({ params }: Params) {
  const { locale } = await params;
  setRequestLocale(toLocale(locale));
  const t = await getTranslations("Settings");

  return (
    <main className={`${shell} grid gap-12 py-10 sm:py-14`}>
      <h1 className="headline text-4xl sm:text-5xl">{t("title")}</h1>

      <ProfilePrivacyCard accountName="" />

      <section id="ai" aria-labelledby="ai-title" className="scroll-mt-8">
        <h2 id="ai-title" className="text-2xl font-semibold tracking-tight">
          {t("ownTitle")}
        </h2>
        <div className="mt-3 grid max-w-prose gap-3 leading-relaxed text-fg-secondary">
          <p>{t("p1")}</p>
          <p>{t("p2")}</p>
          <p>{t("p3")}</p>
        </div>
        <div className="mt-8">
          <OwnModelSettings />
        </div>
      </section>
    </main>
  );
}
