"use client";

import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { btnPrimary, btnQuiet, field, label as labelClass } from "@/components/ui";
import { formatDate } from "@/lib/case";
import type { OwnHelper } from "@/lib/helpers/store";
import { jurisdictionLabel } from "@/lib/jurisdictions";
import { CREDENTIAL_KINDS, isRegisterChecked, type CredentialKind } from "@/lib/professions";
import { API } from "@/lib/routes";
import { BadgeText } from "../CredentialBadges";
import { call, errorKey } from "./api";
import { PlacePicker } from "./PlacePicker";

const EMPTY = { kind: "bar_admission" as CredentialKind, jurisdiction: "CH", legalName: "", registerNumber: "", registerUrl: "", note: "" };
type TextKey = "legalName" | "registerNumber" | "registerUrl" | "note";

/**
 * The credentials a provider lists. Anyone may list any of them; each is
 * public at once with the badge "As stated by the provider". A bar admission
 * also goes to a reviewer with its register evidence (sealed on arrival, read
 * only by the reviewer), and shows "Checked against the register" only once
 * that check is complete. The form says which badge the entry will carry
 * before it is added.
 */
export function CredentialPanel({ helper, onChanged }: { helper: OwnHelper; onChanged: (h: OwnHelper) => void }) {
  const t = useTranslations("HelperDesk");
  const k = useTranslations("Credentials");
  const locale = useLocale();
  const [form, setForm] = useState(EMPTY);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const checkable = isRegisterChecked(form.kind);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const body = checkable ? form : { kind: form.kind, jurisdiction: form.jurisdiction };
    const r = await call<{ helper: OwnHelper }>(API.helperCredentials, { method: "POST", body });
    setBusy(false);
    if (r.ok) {
      onChanged(r.data.helper);
      setForm(EMPTY);
    } else setError(r.error);
  }

  async function withdraw(id: string) {
    const r = await call<{ helper: OwnHelper }>(API.helperCredential(id), { method: "DELETE" });
    if (r.ok) onChanged(r.data.helper);
    else setError(r.error);
  }

  const input = (key: TextKey, type = "text", required = true) => (
    <label className="grid gap-1">
      <span className={labelClass}>{t(`credential.${key}`)}</span>
      <input
        type={type}
        value={form[key]}
        onChange={(e) => setForm((f) => ({ ...f, [key]: e.target.value }))}
        className={field}
        required={required}
        {...(type === "url" ? { pattern: "https://.*" } : {})}
      />
    </label>
  );

  return (
    <div className="grid gap-5">
      <p className="text-sm text-fg-secondary">{t("credential.lead")}</p>
      {helper.credentials.length > 0 && (
        <ul className="grid gap-2">
          {helper.credentials.map((c) => (
            <li key={c.id} className="flex flex-wrap items-center justify-between gap-3 border-b border-border-subtle pb-2">
              <span>
                <span className="font-medium">
                  {k("line", { kind: k(`kinds.${c.kind}`), place: jurisdictionLabel(c.jurisdiction, locale) })}
                </span>
                <span className="ml-3 inline-flex flex-wrap items-baseline gap-x-2 text-sm text-fg-secondary">
                  {c.badge && <BadgeText badge={c.badge} />}
                  {/* Beside the badge: where the register check stands. A stated credential has none. */}
                  {c.badge !== "checked" && isRegisterChecked(c.kind) && (c.status === "verified" ? t("credential.expired") : t(`credential.status.${c.status}`))}
                  {!isRegisterChecked(c.kind) && !c.badge && t(`credential.status.${c.status}`)}
                  {c.badge === "checked" && c.expiresAt && t("credential.until", { date: formatDate(c.expiresAt.slice(0, 10), locale) })}
                </span>
                {c.reviewNote && c.status === "rejected" && (
                  <span className="block text-sm text-fg-secondary">{t("credential.reason", { note: c.reviewNote })}</span>
                )}
              </span>
              {(c.status === "pending" || c.status === "verified") && (
                <button type="button" className={btnQuiet} onClick={() => withdraw(c.id)}>
                  {t("credential.withdraw")}
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
      <form onSubmit={submit} className="grid gap-4">
        <label className="grid gap-1">
          <span className={labelClass}>{t("credential.kind")}</span>
          <select
            value={form.kind}
            onChange={(e) => setForm((f) => ({ ...f, kind: e.target.value as CredentialKind }))}
            className={field}
          >
            {CREDENTIAL_KINDS.map((kind) => (
              <option key={kind} value={kind}>
                {k(`kinds.${kind}`)}
              </option>
            ))}
          </select>
        </label>
        <PlacePicker single label={t("credential.place")} value={[form.jurisdiction]} onChange={([v]) => setForm((f) => ({ ...f, jurisdiction: v ?? "CH" }))} />
        {checkable && (
          <>
            {input("legalName")}
            {input("registerNumber")}
            {input("registerUrl", "url")}
            {input("note", "text", false)}
          </>
        )}
        <p className="text-sm text-fg-secondary" role="note">
          {t(checkable ? "credential.willCheck" : "credential.willState")} <BadgeText badge="stated" />
        </p>
        {error && (
          <p role="alert" className="text-sm text-accent">
            {t(errorKey(error))}
          </p>
        )}
        <p>
          <button type="submit" className={btnPrimary} disabled={busy}>
            {t(checkable ? "credential.submit" : "credential.add")}
          </button>
        </p>
      </form>
    </div>
  );
}
