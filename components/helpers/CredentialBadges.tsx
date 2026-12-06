import { useLocale, useTranslations } from "next-intl";
import type { CredentialBadge, PublicCredential } from "@/lib/helpers/badges";
import { jurisdictionLabel } from "@/lib/jurisdictions";

/**
 * The badge itself: one of two, and the same words everywhere a credential is
 * shown. Green is for what was checked against the register; a stated
 * credential is plain, never coloured to look like more than it is.
 */
export function BadgeText({ badge }: { badge: CredentialBadge }) {
  const t = useTranslations("Credentials");
  return (
    <span data-badge={badge} className={`font-mono text-xs ${badge === "checked" ? "text-status-positive" : "text-fg-secondary"}`}>
      {t(`badge.${badge}`)}
    </span>
  );
}

/** A provider's credentials, one per line: what it is, where, and its badge. */
export function CredentialBadges({ credentials }: { credentials: readonly PublicCredential[] }) {
  const t = useTranslations("Credentials");
  const locale = useLocale();
  if (credentials.length === 0) return <span className="text-xs text-fg-tertiary">{t("none")}</span>;
  return (
    <span className="grid gap-1">
      {credentials.map((c) => (
        <span key={c.id} className="flex flex-wrap items-baseline gap-x-2 text-sm">
          <span>{t("line", { kind: t(`kinds.${c.kind}`), place: jurisdictionLabel(c.jurisdiction, locale) })}</span>
          <BadgeText badge={c.badge} />
        </span>
      ))}
    </span>
  );
}
