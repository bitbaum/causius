import "@/lib/police-contact/police.css";
import type { Metadata } from "next";
import { btnPrimary, btnQuiet } from "@/components/ui";
import { languageHref } from "@/i18n/navigation";
import { ArticleText } from "@/lib/police-contact/ArticleText";
import { PIKETT_TEL, RIGHTS_CONTENT } from "@/lib/police-contact/content";
import { isPoliceLocale, NO_INDEX, policeLocale } from "@/lib/police-contact/gate";
import { RegisterOffline } from "@/lib/police-contact/RegisterOffline";
import { ROUTES } from "@/lib/routes";
import { PrintButton } from "./PrintButton";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  return { title: RIGHTS_CONTENT[isPoliceLocale(locale) ? locale : "en"].ui.rightsTitle, robots: NO_INDEX };
}

/** The card: everything on one screen to scroll, and on one A4 page on paper. */
export default async function RightsPage({ params }: { params: Promise<{ locale: string }> }) {
  const locale = policeLocale((await params).locale);
  const c = RIGHTS_CONTENT[locale];
  const other = locale === "de" ? "en" : "de";

  return (
    <main className="pc-card mx-auto grid max-w-2xl gap-6 px-4 py-6">
      <RegisterOffline />
      <h1 className="headline text-4xl">{c.ui.rightsTitle}</h1>
      <p className="text-sm text-fg-secondary">{c.scope}</p>
      <p className="font-semibold">{c.ui.notAdvice}</p>
      <div className="pc-screen-only grid gap-3">
        <a href={PIKETT_TEL} className={`${btnPrimary} min-h-16 justify-center text-center`}>
          {c.ui.pikettLabel}
        </a>
        <PrintButton label={c.ui.print} className={`${btnQuiet} min-h-11 justify-center`} />
        <a href={languageHref(ROUTES.stopped, locale)} className="text-link inline-flex min-h-11 items-center">
          {c.ui.policeContact}
        </a>
      </div>
      <ol className="grid gap-6">
        {c.items.map((item, i) => (
          <li key={i} data-item={i + 1} className="grid gap-2">
            <span className="font-mono font-bold">{i + 1}.</span>
            {item.paragraphs.map((p) => (
              <p key={p}>
                <ArticleText text={p} />
              </p>
            ))}
            {/* The pocket lines: item 8. */}
            {item.paragraphs.length === 0 && (
              <>
                <ul className="grid gap-2">
                  {c.pocket.map((line) => (
                    <li key={line.de}>
                      <p lang={locale} className="font-semibold">{line[locale]}</p>
                      <p lang={other} className="text-fg-secondary">{line[other]}</p>
                      <p className="pc-refs text-sm">
                        <ArticleText text={line.ref} />
                      </p>
                    </li>
                  ))}
                </ul>
                <p>{c.pocketNote}</p>
                <div className="text-sm text-fg-tertiary">
                  <span className="kicker">{c.ui.optional}</span>
                  <p lang={locale}>{c.optionalPocket[locale]}</p>
                  <p lang={other}>{c.optionalPocket[other]}</p>
                </div>
              </>
            )}
            {item.articles && (
              <p className="pc-refs text-sm text-fg-secondary">
                {c.ui.articles} <ArticleText text={item.articles} />
              </p>
            )}
            {/* Item 3 refers to "section 4" of the reviewed text: it is printed right under it. */}
            {i === 2 && (
              <div className="grid gap-2 border-l-2 border-border pl-3 text-sm">
                <span className="kicker">{c.ui.section4}</span>
                <p>
                  <ArticleText text={c.section4.wording} />
                </p>
                <p>
                  <ArticleText text={c.section4.witnesses} />
                </p>
              </div>
            )}
          </li>
        ))}
      </ol>
      <p className="text-sm">{c.disclaimer}</p>
    </main>
  );
}
