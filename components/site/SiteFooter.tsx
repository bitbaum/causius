import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { FLEET_SLUG, loadFleetPresence } from "@/lib/fleet";
import { EXTERNAL, ROUTES } from "@/lib/routes";
import { Logo } from "./Logo";

const SECTIONS = [
  {
    key: "product",
    links: [
      { key: "settlement", href: ROUTES.settlement },
      { key: "clause", href: ROUTES.clause },
      { key: "matters", href: ROUTES.matters },
      { key: "quick", href: ROUTES.newCase },
      { key: "cases", href: ROUTES.cases },
    ],
  },
  {
    key: "solutions",
    links: [
      { key: "forClients", href: ROUTES.forClients },
      { key: "forLawyers", href: ROUTES.forLawyers },
      { key: "helpers", href: ROUTES.helpers },
      { key: "helperDesk", href: ROUTES.helperDesk },
    ],
  },
  {
    key: "platform",
    links: [
      { key: "security", href: ROUTES.security },
      { key: "platform", href: ROUTES.platform },
      { key: "ecosystem", href: ROUTES.ecosystem },
      { key: "settings", href: ROUTES.settings },
    ],
  },
  {
    key: "open",
    links: [
      { key: "investors", href: ROUTES.investors },
      { key: "roadmap", href: ROUTES.roadmap },
      { key: "changelog", href: ROUTES.changelog },
    ],
  },
] as const;

const linkClass = "inline-flex min-h-10 items-center transition-colors hover:text-fg-primary";

export async function SiteFooter() {
  const t = await getTranslations("Footer");
  const { pillars, orangecatUrl, solonUrl } = await loadFleetPresence();
  const siblings = pillars.filter((p) => p.slug !== FLEET_SLUG && p.url);

  return (
    <footer className="mt-24 border-t border-border-subtle bg-surface-public">
      <div className="section-shell py-16">
        <div className="grid grid-cols-2 gap-10 md:grid-cols-5">
          <div className="col-span-2 md:col-span-1">
            <Logo size="sm" />
            <p className="mt-4 max-w-xs text-sm leading-relaxed text-fg-secondary">{t("tagline")}</p>
            <p className="mt-4 text-xs text-fg-tertiary">
              <a
                href={EXTERNAL.solon}
                target="_blank"
                rel="noopener noreferrer"
                className="text-link"
              >
                {t("links.solonLaw")} ↗
              </a>
            </p>
          </div>
          {SECTIONS.map((section) => (
            <div key={section.key}>
              <div className="kicker">{t(`sections.${section.key}`)}</div>
              <ul className="mt-3 text-sm text-fg-secondary">
                {section.links.map((l) => (
                  <li key={l.key}>
                    <Link href={l.href} className={linkClass}>
                      {t(`links.${l.key}`)}
                    </Link>
                  </li>
                ))}
                {section.key === "open" && (
                  <>
                    {EXTERNAL.repo && (
                      <li>
                        <a href={EXTERNAL.repo} className={linkClass}>
                          {t("links.source")}
                        </a>
                      </li>
                    )}
                    {EXTERNAL.license && (
                      <li>
                        <a href={EXTERNAL.license} className={linkClass}>
                          {t("links.license")}
                        </a>
                      </li>
                    )}
                    {orangecatUrl && (
                      <li>
                        <a href={orangecatUrl} className={linkClass}>
                          {t("links.orangecat")}
                        </a>
                      </li>
                    )}
                    {solonUrl && (
                      <li>
                        <a href={solonUrl} className={linkClass}>
                          {t("links.solon")}
                        </a>
                      </li>
                    )}
                  </>
                )}
              </ul>
            </div>
          ))}
        </div>

        <p className="mt-14 max-w-copy text-sm text-fg-secondary">{t("disclaimer")}</p>

        <div className="mt-8 flex flex-col gap-3 border-t border-border-subtle pt-6 text-xs text-fg-tertiary sm:flex-row sm:items-center sm:justify-between">
          <div>{t("openSource")}</div>
          {siblings.length > 0 && (
            <ul aria-label={t("fleet")} className="flex flex-wrap gap-x-6">
              {siblings.map((p) => (
                <li key={p.slug}>
                  <a
                    href={p.url!}
                    className="inline-flex min-h-11 min-w-11 items-center justify-center px-2 transition-colors hover:text-fg-primary"
                  >
                    {p.name}
                  </a>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </footer>
  );
}
