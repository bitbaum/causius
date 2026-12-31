import { useTranslations } from "next-intl";
import { gapsOn, type ScreenPath } from "@/lib/compliance/registry";

/**
 * What is not yet compliant about the screen the reader is on, in one small
 * line. Which screens and which gaps is lib/compliance/registry.ts; renders
 * nothing once every feature here is past `not_yet`.
 */
export function ComplianceNotice({ screen, className = "mt-4" }: { screen: ScreenPath; className?: string }) {
  const t = useTranslations("Compliance");
  const gaps = gapsOn(screen);
  if (gaps.length === 0) return null;
  return (
    <p role="note" data-compliance={gaps.join(" ")} className={`${className} max-w-prose border-l-2 border-border-strong pl-3 text-xs leading-relaxed text-fg-secondary`}>
      {t("notYet", { gap: gaps.map((id) => t(`gap.${id}` as "gap.hosting")).join("; ") })}
    </p>
  );
}
