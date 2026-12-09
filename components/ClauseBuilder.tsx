"use client";

import { useTranslations } from "next-intl";
import { useMemo, useState } from "react";
import { btnPrimary, btnQuiet, card, chip, field, label, notice } from "@/components/ui";
import { Link } from "@/i18n/navigation";
import {
  buildSettlementClause,
  CLAUSE_FALLBACKS,
  CLAUSE_KINDS,
  CLAUSE_WINDOWS,
  DEFAULT_CLAUSE_OPTIONS,
  JURISDICTION_PRESETS,
  type ClauseFallback,
  type ClauseKind,
  type ClauseWindow,
} from "@/lib/clause";
import { ROUTES } from "@/lib/routes";

export function ClauseBuilder() {
  const t = useTranslations("Clause");
  const [kind, setKind] = useState<ClauseKind>(DEFAULT_CLAUSE_OPTIONS.kind);
  const [windowDays, setWindowDays] = useState<ClauseWindow>(DEFAULT_CLAUSE_OPTIONS.windowDays);
  const [fallback, setFallback] = useState<ClauseFallback>(DEFAULT_CLAUSE_OPTIONS.fallback);
  const [jurisdiction, setJurisdiction] = useState(DEFAULT_CLAUSE_OPTIONS.jurisdiction);
  const [copied, setCopied] = useState(false);

  const clauseText = useMemo(
    () => buildSettlementClause({ kind, windowDays, fallback, jurisdiction }),
    [kind, windowDays, fallback, jurisdiction],
  );

  async function copyClause() {
    try {
      await navigator.clipboard.writeText(clauseText);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      setCopied(false);
    }
  }

  return (
    <div className="grid gap-10 lg:grid-cols-[20rem_1fr] lg:items-start">
      <div className={`${card} grid gap-6`}>
        <div>
          <span className={label}>{t("controls.kind")}</span>
          <div className="mt-2 flex flex-wrap gap-2">
            {CLAUSE_KINDS.map((k) => (
              <button
                key={k}
                type="button"
                aria-pressed={kind === k}
                onClick={() => setKind(k)}
                className={chip}
              >
                {t(`kinds.${k}`)}
              </button>
            ))}
          </div>
        </div>

        <div>
          <span className={label}>{t("controls.window")}</span>
          <div className="mt-2 flex flex-wrap gap-2">
            {CLAUSE_WINDOWS.map((days) => (
              <button
                key={days}
                type="button"
                aria-pressed={windowDays === days}
                onClick={() => setWindowDays(days)}
                className={chip}
              >
                {t("days", { count: days })}
              </button>
            ))}
          </div>
        </div>

        <div>
          <span className={label}>{t("controls.fallback")}</span>
          <div className="mt-2 flex flex-wrap gap-2">
            {CLAUSE_FALLBACKS.map((fb) => (
              <button
                key={fb}
                type="button"
                aria-pressed={fallback === fb}
                onClick={() => setFallback(fb)}
                className={chip}
              >
                {t(`fallbacks.${fb}`)}
              </button>
            ))}
          </div>
        </div>

        <div>
          <label htmlFor="clause-jurisdiction" className={label}>
            {t("controls.jurisdiction")}
          </label>
          <input
            id="clause-jurisdiction"
            type="text"
            value={jurisdiction}
            onChange={(e) => setJurisdiction(e.target.value)}
            placeholder={t("controls.jurisdictionPlaceholder")}
            className={`${field} mt-2 w-full`}
          />
          <div className="mt-2 flex flex-wrap gap-1.5">
            {JURISDICTION_PRESETS.map((preset) => (
              <button
                key={preset}
                type="button"
                aria-pressed={jurisdiction === preset}
                onClick={() => setJurisdiction(preset)}
                className="rounded-control border border-border px-2.5 py-1 text-xs text-fg-secondary transition-colors hover:border-fg-muted hover:text-fg-primary aria-pressed:border-accent aria-pressed:bg-accent/10 aria-pressed:text-fg-primary"
              >
                {preset}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="grid gap-5">
        <div className={`${card} bg-surface-public`}>
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border-subtle pb-4">
            <span className="kicker">{t("preview.kicker")}</span>
            <button type="button" onClick={copyClause} className={btnPrimary}>
              {copied ? t("preview.copied") : t("preview.copy")}
            </button>
          </div>
          <pre className="mt-5 whitespace-pre-wrap font-sans text-sm leading-relaxed text-fg-primary">
            {clauseText}
          </pre>
        </div>

        <p className={notice}>{t("preview.disclaimer")}</p>

        <div className="flex flex-wrap gap-3">
          <Link href={ROUTES.settlement} className={btnPrimary}>
            {t("actions.tryDemo")}
          </Link>
          <Link href={ROUTES.helpers} className={btnQuiet}>
            {t("actions.findLawyer")}
          </Link>
        </div>
      </div>
    </div>
  );
}
