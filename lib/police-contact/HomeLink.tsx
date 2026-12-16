import { languageHref } from "@/i18n/navigation";
import { ROUTES } from "@/lib/routes";
import { RIGHTS_CONTENT } from "./content";
import { policeContactEnabled } from "./flag";
import { isPoliceLocale } from "./gate";

/**
 * The home page's one way in, drawn only when the flag is on. A plain <a>: a
 * full page load, so the offline worker sees it and no other script comes along.
 */
export function PoliceContactLink({ locale }: { locale: string }) {
  if (!policeContactEnabled() || !isPoliceLocale(locale)) return null;
  return (
    <a href={languageHref(ROUTES.stopped, locale)} className="text-link">
      {RIGHTS_CONTENT[locale].ui.policeContact}
    </a>
  );
}
