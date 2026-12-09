"use client";

import { byokLabel } from "@bitbaum/ai-kit/byok";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { btnQuiet, card, field } from "@/components/ui";
import { Link } from "@/i18n/navigation";
import { ROUTES } from "@/lib/routes";
import { saveOwnWords, useCases, useHydrated, useOwnModel, useOwnWords } from "@/lib/store";

export function ProfilePrivacyCard({ accountName }: { accountName: string }) {
  const t = useTranslations("AccountHub");
  const hydrated = useHydrated();
  const words = useOwnWords();
  const localCases = useCases();
  const ownModel = useOwnModel();
  const [draft, setDraft] = useState("");

  function addWord(e: React.FormEvent) {
    e.preventDefault();
    const parts = draft
      .split(/[,;\n]/)
      .map((w) => w.trim())
      .filter((w) => w.length >= 2 && w.length <= 120);
    if (!parts.length) return;
    const merged = [...new Set([...words, ...parts])].slice(0, 50);
    saveOwnWords(merged);
    setDraft("");
  }

  function removeWord(target: string) {
    saveOwnWords(words.filter((w) => w !== target));
  }

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <div className={`${card} grid gap-4`}>
        <div>
          <span className="kicker">{t("privacy.kicker")}</span>
          <h2 className="mt-2 text-lg font-semibold text-fg-primary">{t("privacy.title")}</h2>
          <p className="mt-1 text-sm text-fg-secondary">{t("privacy.body")}</p>
        </div>

        <form onSubmit={addWord} className="flex flex-wrap gap-2">
          <label htmlFor="profile-hide-word" className="sr-only">
            {t("privacy.addPlaceholder")}
          </label>
          <input
            id="profile-hide-word"
            type="text"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder={t("privacy.addPlaceholder")}
            className={`${field} min-w-0 flex-1`}
          />
          <button type="submit" className={btnQuiet}>
            {t("privacy.addButton")}
          </button>
        </form>

        <div className="flex flex-wrap gap-2">
          {accountName.trim().length >= 2 && (
            <span className="inline-flex min-h-9 items-center rounded-control border border-border-subtle bg-surface-public px-3 text-xs text-fg-secondary">
              {accountName.trim()} · {t("privacy.autoHidden")}
            </span>
          )}
          {hydrated &&
            words.map((word) => (
              <button
                key={word}
                type="button"
                onClick={() => removeWord(word)}
                title={t("privacy.removeWord", { word })}
                className="inline-flex min-h-9 items-center gap-1.5 rounded-control border border-border px-3 text-xs text-fg-primary transition-colors hover:border-accent"
              >
                <span>{word}</span>
                <span aria-hidden="true" className="text-fg-tertiary">
                  ×
                </span>
              </button>
            ))}
          {hydrated && words.length === 0 && (
            <p className="text-xs text-fg-tertiary">{t("privacy.empty")}</p>
          )}
        </div>
      </div>

      <div className={`${card} flex flex-col justify-between gap-5`}>
        <div className="grid gap-4">
          <div>
            <span className="kicker">{t("device.kicker")}</span>
            <h2 className="mt-2 text-lg font-semibold text-fg-primary">{t("device.title")}</h2>
          </div>

          <dl className="grid gap-3 border-t border-border-subtle pt-4 text-sm">
            <div className="flex items-center justify-between gap-4">
              <dt className="text-fg-secondary">{t("device.quickCases")}</dt>
              <dd className="font-mono text-fg-primary">
                {hydrated ? localCases.length : "—"}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-4">
              <dt className="text-fg-secondary">{t("device.hiddenWords")}</dt>
              <dd className="font-mono text-fg-primary">
                {hydrated ? words.length : "—"}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-4">
              <dt className="text-fg-secondary">{t("device.model")}</dt>
              <dd className="text-right text-xs text-fg-primary">
                {hydrated
                  ? ownModel
                    ? byokLabel(ownModel)
                    : t("device.sharedModel")
                  : "—"}
              </dd>
            </div>
          </dl>
        </div>

        <div className="flex flex-wrap gap-2 border-t border-border-subtle pt-4">
          <Link href={ROUTES.cases} className={btnQuiet}>
            {t("device.openCases")}
          </Link>
          <a href="#ai" className={btnQuiet}>
            {t("device.manageModel")}
          </a>
        </div>
      </div>
    </div>
  );
}
