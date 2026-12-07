import { createNavigation } from "next-intl/navigation";
import { routing, type Locale } from "./routing";

/**
 * Language-aware navigation. Use these instead of next/link and
 * next/navigation for any link inside the site, so a reader on /de stays
 * on /de.
 */
export const { Link, redirect, usePathname, useRouter, getPathname } = createNavigation(routing);

/**
 * The same page in another language, as a plain href: "/matters/x" → "/de/matters/x".
 * The switcher uses it on an ordinary <a>, so changing the language is a full
 * page load that the server renders in that language. Live (7 Dec): on a matter
 * page the client-side Link switch left the reader on /en.
 */
export function languageHref(pathname: string, locale: Locale): string {
  return getPathname({ href: pathname, locale });
}
