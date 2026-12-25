"use client";

import { useLocale, useTranslations } from "next-intl";
import { useState, type FormEvent } from "react";
import { btnPrimary, btnQuiet, field, link } from "@/components/ui";
import { Link, useRouter } from "@/i18n/navigation";
import { jurisdictionLabel } from "@/lib/jurisdictions";
import type { RoomBadge, RoomState } from "@/lib/matters/case-space";
import type { InvitedRole } from "@/lib/matters/room-policy";
import { API, ROUTES } from "@/lib/routes";

const knownErrors = ["invite_unavailable", "room_full", "room_busy", "consent_required", "two_factor_required", "credentials_changed"] as const;
function errorKey(code: string | undefined) {
  return knownErrors.find((known) => known === code) ?? "failed";
}

function Badge({ badge, role }: { badge: RoomBadge; role: InvitedRole }) {
  const t = useTranslations("CaseSpace");
  const professions = useTranslations("Credentials.badge");
  const locale = useLocale();
  return (
    <div className="grid gap-1 text-sm text-fg-secondary">
      <p>{professions(badge.badge)}</p>
      {badge.badge === "checked" ? (
        <p>{t("registered", {
          register: t("register", { place: jurisdictionLabel(badge.jurisdiction, locale) }),
          date: new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeZone: "UTC" }).format(new Date(badge.date)),
        })}</p>
      ) : role !== "observer" && <p>{t(role === "counsel" ? "credentialsChanged" : "advisorNotice")}</p>}
    </div>
  );
}

export function CaseSpace({ id, state, selectedHelper, client, quiet = false, onChange }: {
  id: string;
  state: RoomState;
  selectedHelper?: { id: string; name: string };
  client: boolean;
  /** Another button on the page is the obvious next one ("Draft reply"). */
  quiet?: boolean;
  onChange: () => Promise<void>;
}) {
  const t = useTranslations("CaseSpace");
  const locale = useLocale();
  const [form, setForm] = useState(Boolean(selectedHelper));
  const [busy, setBusy] = useState(false);
  const [deliveryFailed, setDeliveryFailed] = useState(false);
  const [error, setError] = useState<ReturnType<typeof errorKey> | null>(null);
  const [target, setTarget] = useState<{ email: string } | { helperId: string } | null>(null);

  async function send(recipient: NonNullable<typeof target>, consent: boolean) {
    setBusy(true);
    setError(null);
    try {
      const r = await fetch(API.matterRoom(id), { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ target: recipient, consent, locale }) });
      const result = await r.json();
      if (!r.ok) {
        setError(errorKey(result.error));
        return;
      }
      setTarget(recipient);
      setDeliveryFailed(!result.sent);
      setForm(false);
      await onChange();
    } catch {
      setError("failed");
    } finally {
      setBusy(false);
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    await send(selectedHelper ? { helperId: selectedHelper.id } : { email: String(data.get("email")) }, data.has("consent"));
  }

  async function remove() {
    setBusy(true);
    setError(null);
    try {
      const r = await fetch(API.matterRoom(id), { method: "DELETE", headers: { "content-type": "application/json" }, body: JSON.stringify({ inviteId: state.inviteId }) });
      if (!r.ok) setError("failed");
      else {
        setDeliveryFailed(false);
        setTarget(null);
        await onChange();
      }
    } catch {
      setError("failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="my-5 grid gap-3 border-y border-border-subtle py-4" aria-label={t("room")}>
      <p className="text-sm font-medium">{t(client ? "youAndAgent" : "clientAndAgent")}</p>
      {state.member && (
        <div className="grid gap-1">
          <p className="text-sm font-medium">{t("alias", { alias: state.member.alias })} · {t(`role.${state.member.role}`)}</p>
          <Badge badge={state.member.badge} role={state.member.role} />
          {state.member.legalName && <p className="text-sm">{t("engagedName", { name: state.member.legalName })}</p>}
        </div>
      )}
      {state.pending && <p role="status" className="text-sm">{t(deliveryFailed ? "deliveryFailed" : "pending")}</p>}
      {state.pending && deliveryFailed && target && (
        <button type="button" className={`${btnPrimary} justify-self-start`} disabled={busy} onClick={() => void send(target, true)}>{t("resend")}</button>
      )}
      {state.inviteId && (
        <button type="button" className={`${btnQuiet} justify-self-start`} disabled={busy} onClick={remove}>
          {t(state.pending ? "withdraw" : "remove")}
        </button>
      )}
      {state.canInvite && !form && (
        <button type="button" className={`${quiet ? btnQuiet : btnPrimary} justify-self-start`} onClick={() => setForm(true)}>{t("invite")}</button>
      )}
      {state.canInvite && form && (
        <form className="grid max-w-prose gap-3 text-sm" onSubmit={submit}>
          {selectedHelper ? (
            <p className="font-medium">{t("inviteNamed", { name: selectedHelper.name })}</p>
          ) : (
            <>
              <label className="grid gap-1">
                {t("email")}
                <input className={field} name="email" type="email" required autoComplete="email" maxLength={254} aria-describedby="room-email-hint" />
              </label>
              <p id="room-email-hint" className="text-fg-secondary">{t("emailHint")}</p>
            </>
          )}
          <p>{t("access")}</p>
          <p className="text-fg-secondary">{t("outsideConsent")}</p>
          <p className="text-fg-secondary">{t("afterJoining")}</p>
          <label className="flex min-h-11 items-start gap-2">
            <input className="mt-1 h-5 w-5 shrink-0" type="checkbox" name="consent" required />
            {t("consent")}
          </label>
          <div className="flex flex-wrap items-center gap-3">
            <button type="submit" className={btnPrimary} disabled={busy}>{t("send")}</button>
            <button type="button" className={btnQuiet} onClick={() => setForm(false)}>{t("cancel")}</button>
            {!selectedHelper && <Link className={`${link} inline-flex min-h-11 items-center`} href={{ pathname: ROUTES.helpers, query: { from: id } }}>{t("marketplace")}</Link>}
          </div>
        </form>
      )}
      {error && <p className="text-sm text-accent" role="alert">{t(`errors.${error}`)}</p>}
    </section>
  );
}

export function RoomInviteAcceptance({ id, role, badge }: { id: string; role: InvitedRole; badge: RoomBadge }) {
  const t = useTranslations("CaseSpace");
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ReturnType<typeof errorKey> | null>(null);

  async function accept() {
    setBusy(true);
    setError(null);
    try {
      const response = await fetch(API.roomInvite(id), { method: "POST" });
      const data = await response.json();
      if (!response.ok) setError(errorKey(data.error));
      else router.replace(ROUTES.matterById(data.matterId));
    } catch {
      setError("failed");
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="grid max-w-prose gap-4">
      <h1 className="headline text-3xl sm:text-4xl">{t("invitation")}</h1>
      <p>{t(`role.${role}`)}</p>
      <Badge badge={badge} role={role} />
      <p>{t("access")} {t(role === "observer" ? "readOnly" : "canPost")}</p>
      <button type="button" className={`${btnPrimary} justify-self-start`} disabled={busy} onClick={accept}>{t("accept")}</button>
      {error && <p className="text-sm text-accent" role="alert">{t(`errors.${error}`)}</p>}
      {error === "two_factor_required" && <Link href={ROUTES.account} className={link}>{t("account")}</Link>}
    </section>
  );
}
