import { useLocale, useTranslations } from "next-intl";
import { card } from "@/components/ui";
import { Link } from "@/i18n/navigation";
import { kindLabel } from "@/lib/helpers/badges";
import type { PublicHelper } from "@/lib/helpers/store";
import { ROUTES } from "@/lib/routes";
import { CredentialBadges } from "./CredentialBadges";
import { languageList, placeList } from "./labels";

/** One provider in the directory: what they say they are, where, in which languages, and each credential with its badge. */
export function HelperCard({ helper, matter }: { helper: PublicHelper; matter?: string }) {
  const p = useTranslations("Professions");
  const locale = useLocale();
  return (
    <Link
      href={{ pathname: ROUTES.helperById(helper.id), query: matter ? { matter } : {} }}
      className={`${card} grid gap-2 transition-colors hover:border-fg-muted`}
    >
      <span className="kicker">{p(`label.${kindLabel(helper.kind, helper)}`)}</span>
      <span className="text-xl font-semibold tracking-tight">{helper.name}</span>
      {helper.headline && <span className="text-sm text-fg-secondary">{helper.headline}</span>}
      <span className="text-sm">
        {placeList(helper.jurisdictions, locale)}
        {helper.languages.length > 0 && (
          <span className="text-fg-secondary"> — {languageList(helper.languages, locale)}</span>
        )}
      </span>
      <CredentialBadges credentials={helper.credentials} />
    </Link>
  );
}
