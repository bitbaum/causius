"use client";

import { useLocale, useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";
import { languageHref, Link, usePathname } from "@/i18n/navigation";
import { localeNames, locales } from "@/i18n/routing";
import { widgetAllowed } from "@/lib/police-contact/widget";
import { EXTERNAL, ROUTES } from "@/lib/routes";

/** What the Loki feedback widget puts on the page (components/site/FeedbackWidget.tsx). */
const feedbackWidget = () => (window as { Loki?: { report(): void } }).Loki;

type MenuId = "product" | "solutions" | "trust";

interface MenuItem {
  key: string;
  href: string;
  external?: boolean;
}

const MENUS: { id: MenuId; items: readonly MenuItem[] }[] = [
  {
    id: "product",
    items: [
      { key: "settlement", href: ROUTES.settlement },
      { key: "clause", href: ROUTES.clause },
      { key: "matters", href: ROUTES.matters },
      { key: "quick", href: ROUTES.newCase },
      { key: "cases", href: ROUTES.cases },
    ],
  },
  {
    id: "solutions",
    items: [
      { key: "forClients", href: ROUTES.forClients },
      { key: "forLawyers", href: ROUTES.forLawyers },
      { key: "helpers", href: ROUTES.helpers },
      { key: "helperDesk", href: ROUTES.helperDesk },
    ],
  },
  {
    id: "trust",
    items: [
      { key: "security", href: ROUTES.security },
      { key: "solon", href: EXTERNAL.solon, external: true },
      { key: "platform", href: ROUTES.platform },
      { key: "ecosystem", href: ROUTES.ecosystem },
    ],
  },
];

const triggerClass =
  "inline-flex min-h-11 items-center gap-1.5 px-3 text-sm font-semibold text-fg-secondary transition-colors hover:text-fg-primary aria-expanded:text-fg-primary aria-[current=page]:text-fg-primary aria-[current=page]:underline aria-[current=page]:decoration-accent aria-[current=page]:decoration-2 aria-[current=page]:underline-offset-8";

/**
 * Main navigation megamenu + mobile drawer + language switcher.
 * Keeps top-level chrome to 4 scannable slots (Product, Solutions, Trust & Law,
 * Investors) while putting every product workflow and audience path one click away.
 *
 * On a phone the feedback button is a line in the menu: the widget's own tab lay
 * over the ends of lines (QA, 31 Dec 2026). `data-fc-place="host"` on the menu
 * button tells the widget so, for as long as that button is on screen.
 */
export function SiteNav({ feedback = false }: { feedback?: boolean }) {
  const t = useTranslations("Nav");
  const m = useTranslations("MegaNav");
  const pathname = usePathname();
  const [openMenu, setOpenMenu] = useState<MenuId | null>(null);
  const navRef = useRef<HTMLDivElement>(null);
  const mobileMenu = useRef<HTMLDetailsElement>(null);

  const hostsFeedback = feedback && widgetAllowed(pathname);
  const [widgetHere, setWidgetHere] = useState(false);

  const isCurrent = (href: string) => pathname === href || pathname.startsWith(`${href}/`);

  // Close menus on outside click or Escape key.
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setOpenMenu(null);
        if (mobileMenu.current) mobileMenu.current.open = false;
      }
    }
    function onPointer(e: MouseEvent) {
      if (navRef.current && !navRef.current.contains(e.target as Node)) {
        setOpenMenu(null);
      }
    }
    window.addEventListener("keydown", onKey);
    document.addEventListener("mousedown", onPointer);
    return () => {
      window.removeEventListener("keydown", onKey);
      document.removeEventListener("mousedown", onPointer);
    };
  }, []);

  function closeAll() {
    setOpenMenu(null);
    if (mobileMenu.current) mobileMenu.current.open = false;
  }

  return (
    <div ref={navRef} className="flex items-center gap-1">
      <nav aria-label={t("main")} className="hidden items-center lg:flex">
        {MENUS.map((group) => {
          const active = group.items.some((item) => !item.external && isCurrent(item.href));
          const isOpen = openMenu === group.id;
          return (
            <div key={group.id} className="relative">
              <button
                type="button"
                aria-expanded={isOpen}
                aria-current={active ? "page" : undefined}
                onClick={() => setOpenMenu(isOpen ? null : group.id)}
                className={triggerClass}
              >
                <span>{m(`groups.${group.id}`)}</span>
                <span aria-hidden="true" className="text-[0.65rem] text-fg-tertiary">
                  {isOpen ? "▴" : "▾"}
                </span>
              </button>

              {isOpen && (
                <div className="absolute right-0 top-full z-50 mt-2 w-[26rem] rounded-surface border border-border bg-surface-overlay p-4 shadow-lg">
                  <div className="kicker mb-3 px-2">{m(`groups.${group.id}`)}</div>
                  <ul className="grid gap-1">
                    {group.items.map((item) => {
                      const inner = (
                        <>
                          <span className="block text-sm font-semibold text-fg-primary">
                            {m(`items.${item.key}.title`)}
                            {item.external ? " ↗" : ""}
                          </span>
                          <span className="mt-0.5 block text-xs leading-snug text-fg-secondary">
                            {m(`items.${item.key}.desc`)}
                          </span>
                        </>
                      );
                      const cls =
                        "block rounded-control px-3 py-2.5 transition-colors hover:bg-surface-public";
                      return (
                        <li key={item.key}>
                          {item.external ? (
                            <a
                              href={item.href}
                              target="_blank"
                              rel="noopener noreferrer"
                              onClick={closeAll}
                              className={cls}
                            >
                              {inner}
                            </a>
                          ) : (
                            <Link href={item.href} onClick={closeAll} className={cls}>
                              {inner}
                            </Link>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                </div>
              )}
            </div>
          );
        })}

        <Link
          href={ROUTES.investors}
          aria-current={isCurrent(ROUTES.investors) ? "page" : undefined}
          onClick={closeAll}
          className={triggerClass}
        >
          {m("investors")}
        </Link>
      </nav>

      <div className="hidden sm:block">
        <Languages />
      </div>

      <details ref={mobileMenu} className="relative lg:hidden" onToggle={() => setWidgetHere(!!feedbackWidget())}>
        <summary className="inline-flex min-h-11 cursor-pointer list-none items-center px-2 text-sm font-semibold text-fg-primary sm:px-3 [&::-webkit-details-marker]:hidden">
          {hostsFeedback && <span data-fc-place="host" className="h-px w-px sm:hidden" />}
          {t("menu")}
        </summary>
        <nav
          aria-label={t("main")}
          className="absolute right-0 top-full z-50 mt-2 grid max-h-[80vh] w-72 gap-4 max-sm:fixed max-sm:inset-x-4 max-sm:top-16 max-sm:mt-0 max-sm:w-auto overflow-y-auto rounded-surface border border-border bg-surface-overlay p-4 shadow-lg"
        >
          {MENUS.map((group) => (
            <div key={group.id} className="grid gap-1">
              <div className="kicker px-2">{m(`groups.${group.id}`)}</div>
              {group.items.map((item) =>
                item.external ? (
                  <a
                    key={item.key}
                    href={item.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={closeAll}
                    className="inline-flex min-h-10 items-center rounded-control px-2 text-sm text-fg-secondary hover:bg-surface-public hover:text-fg-primary"
                  >
                    {m(`items.${item.key}.title`)} ↗
                  </a>
                ) : (
                  <Link
                    key={item.key}
                    href={item.href}
                    onClick={closeAll}
                    className="inline-flex min-h-10 items-center rounded-control px-2 text-sm text-fg-secondary hover:bg-surface-public hover:text-fg-primary"
                  >
                    {m(`items.${item.key}.title`)}
                  </Link>
                ),
              )}
            </div>
          ))}
          <div className="border-t border-border-subtle pt-2">
            <Link
              href={ROUTES.investors}
              onClick={closeAll}
              className="inline-flex min-h-10 items-center px-2 text-sm font-semibold text-fg-primary"
            >
              {m("investors")}
            </Link>
          </div>
          {hostsFeedback && widgetHere && (
            <div className="border-t border-border-subtle pt-2 sm:hidden">
              <button
                type="button"
                onClick={() => {
                  closeAll();
                  feedbackWidget()?.report();
                }}
                className="inline-flex min-h-11 items-center px-2 text-sm font-semibold text-fg-primary"
              >
                {t("feedback")}
              </button>
            </div>
          )}
          <div className="border-t border-border-subtle pt-2 sm:hidden">
            <Languages />
          </div>
        </nav>
      </details>
    </div>
  );
}

function Languages() {
  const t = useTranslations("Nav");
  const locale = useLocale();
  const pathname = usePathname();
  return (
    <nav aria-label={t("language")} className="flex items-center">
      {locales.map((l) => (
        <a
          key={l}
          href={languageHref(pathname, l)}
          lang={l}
          hrefLang={l}
          aria-current={l === locale ? "true" : undefined}
          title={localeNames[l]}
          className="inline-flex min-h-11 min-w-11 items-center justify-center font-mono text-xs uppercase text-fg-tertiary transition-colors hover:text-fg-primary aria-[current=true]:text-fg-primary"
        >
          <span aria-hidden="true">{l}</span>
          <span className="sr-only">{localeNames[l]}</span>
        </a>
      ))}
    </nav>
  );
}
