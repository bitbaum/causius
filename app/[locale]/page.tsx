import { getLocale, getTranslations, setRequestLocale } from "next-intl/server";
import { MatterDemo } from "@/components/home/MatterDemo";
import { Markets } from "@/components/home/Markets";
import { PrivacyFlow } from "@/components/home/PrivacyFlow";
import { Link } from "@/i18n/navigation";
import { toLocale } from "@/i18n/routing";
import { ROUTES } from "@/lib/routes";
import { jurisdictionLabel, MARKETS } from "@/lib/jurisdictions";

/**
 * The front door: three sections, one button. The product working a letter
 * (and the one action: start a quick check), the anonymisation itself, and
 * where it is set up and the people in the loop: a marketplace where providers
 * list their credentials, and a case tool lawyers and firms use too. Everything
 * else is one click away on its own page. Prose is a line or two
 * (lib/copy-budget.test.ts holds the words).
 *
 * Nothing is claimed that is not true today: no counts of users or helpers,
 * no testimonials, no "trusted by". The example letter is invented, and says so.
 * The time and comparison pictures (components/home) are kept for the pages
 * that explain them; the front door no longer carries them.
 */
export default async function Home({ params }: { params: Promise<{ locale: string }> }) {
  setRequestLocale(toLocale((await params).locale));
  const t = await getTranslations("Home");
  const locale = await getLocale();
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
            <div className="mt-10">
              <Link href={ROUTES.newCase} className="btn-frame-accent">
                {t("hero.quick")}
              </Link>
            </div>
            <p className="mt-4 text-sm text-fg-tertiary">
              {t("hero.noAccount")}{" "}
              <Link href={ROUTES.matters} className="text-link">
                {t("hero.open")}
              </Link>
            </p>
          </div>
          <div className="rise">
            <MatterDemo />
          </div>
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
                {t("help.find")}
              </Link>
              <Link href={ROUTES.helperDesk} className="text-link inline-flex min-h-11 items-center">
                {t("help.offer")}
              </Link>
            </p>
          </div>
        </div>
      </section>
    </main>
  );
}
