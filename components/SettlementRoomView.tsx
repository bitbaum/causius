"use client";

import { byokLabel } from "@bitbaum/ai-kit/byok";
import { useLocale, useTranslations } from "next-intl";
import { useCallback, useEffect, useRef, useState } from "react";
import { TextBox, VoiceNote } from "@/components/TextBox";
import { btnPrimary, btnQuiet, card, chip, errorText, link, notice, summaryText } from "@/components/ui";
import { Link } from "@/i18n/navigation";
import { toLocale } from "@/i18n/routing";
import { API, ROUTES } from "@/lib/routes";
import { openRoom, readRoom, type RoomAccess } from "@/lib/settlement-access";
import type { SettlementBrief } from "@/lib/settlement";
import type { RoomView } from "@/lib/settlement-rooms";
import { useOwnModel } from "@/lib/store";

type ResultTab = "settlement" | "offense" | "defense" | "overview";

const ACCESS_ERROR = {
  missing: "missingToken",
  not_found: "notFound",
  invite_used: "inviteUsed",
  not_configured: "notConfigured",
} as const;

function browserStore(): Storage | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

export function SettlementRoomView({ roomId }: { roomId: string }) {
  const t = useTranslations("Settlement");
  const tr = useTranslations("SettlementRoom");
  const locale = toLocale(useLocale());
  const ownModel = useOwnModel();

  const tokenRef = useRef<string>("");
  const [room, setRoom] = useState<RoomView | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [factsDraft, setFactsDraft] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [running, setRunning] = useState(false);
  const [deciding, setDeciding] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [tab, setTab] = useState<ResultTab>("settlement");
  const [copiedDraft, setCopiedDraft] = useState(false);
  /** Set once, right after this browser claimed Party B's invite. */
  const [ownLink, setOwnLink] = useState<string | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);

  const show = useCallback(
    (access: RoomAccess) => {
      if (access.ok) {
        tokenRef.current = access.token;
        setRoom(access.room);
        setLoadError(null);
        if (access.room.myFacts) setFactsDraft(access.room.myFacts);
      } else {
        setRoom(null);
        setLoadError(
          access.error === "offline" || access.error === "rate_limited"
            ? t(`errors.${access.error}`)
            : tr(`errors.${ACCESS_ERROR[access.error]}`),
        );
      }
      setLoading(false);
    },
    [t, tr],
  );

  const reloadRoom = useCallback(async () => {
    setLoading(true);
    show(await readRoom(roomId, tokenRef.current));
  }, [roomId, show]);

  useEffect(() => {
    let stale = false;
    void openRoom(roomId, window.location.hash, browserStore()).then((access) => {
      if (stale) return;
      if (access.ok) {
        // The address bar carries the reader's own key from here on, never the used invite.
        window.history.replaceState(null, "", `#token=${encodeURIComponent(access.token)}`);
        if (access.claimed) setOwnLink(window.location.href);
      }
      show(access);
    });
    return () => {
      stale = true;
    };
  }, [roomId, show]);

  async function copyOwnLink() {
    if (!ownLink) return;
    try {
      await navigator.clipboard.writeText(ownLink);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2500);
    } catch {
      setCopiedLink(false);
    }
  }

  async function handleSubmitFacts(e: React.FormEvent) {
    e.preventDefault();
    setActionError(null);
    if (factsDraft.trim().length < 10) {
      setActionError(tr("errors.shortFacts"));
      return;
    }
    setSubmitting(true);
    try {
      const res = await fetch(API.settlementRoomSubmit(roomId), {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Settlement-Token": tokenRef.current,
        },
        body: JSON.stringify({ facts: factsDraft }),
      });
      const data = (await res.json().catch(() => ({}))) as { room?: RoomView; error?: string };
      if (!res.ok || !data.room) {
        setActionError(tr("errors.submitFailed"));
        return;
      }
      setRoom(data.room);
    } catch {
      setActionError(t("errors.offline"));
    } finally {
      setSubmitting(false);
    }
  }

  async function handleRunSettlement() {
    setActionError(null);
    setRunning(true);
    try {
      const res = await fetch(API.settlementRoomRun(roomId), {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Settlement-Token": tokenRef.current,
        },
        body: JSON.stringify({ locale, byok: ownModel ?? undefined }),
      });
      const data = (await res.json().catch(() => ({}))) as { room?: RoomView; error?: string };
      if (!res.ok || !data.room) {
        const code = data.error ?? "unknown";
        setActionError(
          t(
            `errors.${["empty", "not_configured", "busy", "rate_limited", "bad_own_model", "unreadable_analysis"].includes(code) ? code : "unknown"}`,
          ),
        );
        return;
      }
      setRoom(data.room);
      setTab("settlement");
    } catch {
      setActionError(t("errors.offline"));
    } finally {
      setRunning(false);
    }
  }

  async function handleDecision(payload: { decision: "accepted"; optionId: string } | { decision: "declined" }) {
    setActionError(null);
    setDeciding(true);
    try {
      const res = await fetch(API.settlementRoomDecide(roomId), {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Settlement-Token": tokenRef.current,
        },
        body: JSON.stringify(payload),
      });
      const data = (await res.json().catch(() => ({}))) as { room?: RoomView; error?: string };
      if (!res.ok || !data.room) {
        setActionError(tr("errors.decideFailed"));
        return;
      }
      setRoom(data.room);
    } catch {
      setActionError(t("errors.offline"));
    } finally {
      setDeciding(false);
    }
  }

  async function copyDraft(text: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedDraft(true);
      setTimeout(() => setCopiedDraft(false), 2500);
    } catch {
      setCopiedDraft(false);
    }
  }

  function downloadDraft() {
    if (!room?.analysis) return;
    const blob = new Blob([room.analysis.agreementDraft], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `causius-settlement-draft-${room.id}.txt`;
    a.click();
    URL.revokeObjectURL(url);
  }

  function downloadJson() {
    if (!room?.analysis) return;
    const blob = new Blob([JSON.stringify(room.analysis, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `causius-settlement-room-${room.id}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }

  if (loading) {
    return <p className="text-sm text-fg-secondary">{tr("loading")}</p>;
  }

  if (loadError || !room) {
    return (
      <div className={`${card} grid gap-4`}>
        <p className={errorText}>{loadError ?? tr("errors.notFound")}</p>
        <div>
          <Link href={ROUTES.settlement} className={btnQuiet}>
            {tr("backToSettlement")}
          </Link>
        </div>
      </div>
    );
  }

  const myLabel = room.role === "a" ? room.shared.partyALabel : room.shared.partyBLabel;
  const otherLabel = room.role === "a" ? room.shared.partyBLabel : room.shared.partyALabel;

  return (
    <div className="grid gap-8">
      <div className={`${card} bg-surface-public grid gap-4`}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <span className="kicker">
            {tr(`status.${room.status}`)} · {room.shared.jurisdiction}
          </span>
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" onClick={() => void reloadRoom()} className={btnQuiet}>
              {tr("refresh")}
            </button>
            {room.analysis && (
              <button type="button" onClick={downloadJson} className={btnQuiet}>
                {t("actions.exportJson")}
              </button>
            )}
          </div>
        </div>
        <h2 className="headline text-2xl sm:text-3xl">{room.shared.title}</h2>
        <p className="text-sm text-fg-secondary">
          {tr("youAre", { me: myLabel, other: otherLabel })}
        </p>
        <p className={notice}>{tr("privacyGuarantee")}</p>
        {room.otherLockedOut && <p className={notice}>{tr("otherLockedOut", { other: otherLabel })}</p>}
      </div>

      {ownLink && (
        <div role="status" className={`${card} border-accent grid gap-3`}>
          <span className="kicker">{tr("claimed.kicker")}</span>
          <p className="text-sm text-fg-secondary">{tr("claimed.body")}</p>
          <div>
            <button type="button" onClick={() => void copyOwnLink()} className={btnPrimary}>
              {copiedLink ? tr("create.copied") : tr("create.copyLink")}
            </button>
          </div>
        </div>
      )}

      {room.shared.contract.trim() && (
        <details className={card} open={!room.analysis}>
          <summary className="kicker cursor-pointer">{tr("sharedContract")}</summary>
          <pre className="mt-4 whitespace-pre-wrap font-mono text-xs leading-relaxed text-fg-secondary">
            {room.shared.contract}
          </pre>
        </details>
      )}

      {!room.analysis && (
        <div className="grid gap-6">
          {(room.role === "b" && !room.myFacts) || room.status === "waiting_b" || room.status === "ready" ? (
            <form onSubmit={handleSubmitFacts} className={`${card} grid gap-4`}>
              <TextBox
                id="room-my-facts"
                label={tr("yourPrivateStatement", { party: myLabel })}
                value={factsDraft}
                onChange={(e) => setFactsDraft(e.target.value)}
                placeholder={tr("yourPrivatePlaceholder")}
                rows={6}
                voiceNote={false}
              />
              <VoiceNote />
              <div className="flex flex-wrap items-center justify-between gap-3">
                <span className="text-xs text-fg-tertiary">
                  {room.otherSubmitted
                    ? tr("otherHasSubmitted", { other: otherLabel })
                    : tr("waitingForOther", { other: otherLabel })}
                </span>
                <button type="submit" disabled={submitting} className={btnQuiet}>
                  {submitting
                    ? tr("saving")
                    : room.myFacts
                      ? tr("updateMyStatement")
                      : tr("submitMyStatement")}
                </button>
              </div>
            </form>
          ) : null}

          {room.status === "ready" && (
            <div className={`${card} bg-surface-public flex flex-wrap items-center justify-between gap-4`}>
              <div className="grid gap-1">
                <span className="kicker">{tr("readyKicker")}</span>
                <p className="text-sm text-fg-secondary">{tr("readyBody")}</p>
                <span className="text-xs text-fg-tertiary">
                  {ownModel ? byokLabel(ownModel) : t("form.sharedModel")}
                </span>
              </div>
              <button type="button" disabled={running} onClick={handleRunSettlement} className={btnPrimary}>
                {running ? t("form.running") : t("form.submit")}
              </button>
            </div>
          )}
        </div>
      )}

      {actionError && (
        <div role="alert" className="grid gap-2">
          <p className={errorText}>{actionError}</p>
          <p className="text-xs text-fg-secondary">
            <Link href={ROUTES.ownModel} className={link}>
              {t("errors.useOwnModel")}
            </Link>
          </p>
        </div>
      )}

      {room.analysis && (
        <section className="grid gap-8">
          {room.status === "settled" && (
            <div className={`${card} border-accent bg-surface-public grid gap-2`}>
              <span className="kicker">{tr("settledKicker")}</span>
              <p className="text-sm text-fg-primary">{tr("settledBody")}</p>
            </div>
          )}

          {room.status === "declined" && (
            <div className={`${card} grid gap-3`}>
              <span className="kicker">{tr("declinedKicker")}</span>
              <p className="text-sm text-fg-secondary">{tr("declinedBody")}</p>
              <div>
                <Link href={ROUTES.helpers} className={btnPrimary}>
                  {t("actions.findHelper")}
                </Link>
              </div>
            </div>
          )}

          {room.status === "proposed" && room.decisionMismatch && (
            <p className={notice}>{tr("mismatchNotice")}</p>
          )}

          {room.status === "proposed" && !room.decisionMismatch && room.myDecision === "accepted" && (
            <p className={notice}>{tr("waitingOtherDecision", { other: otherLabel })}</p>
          )}

          <p className={summaryText}>{room.analysis.summary}</p>

          <div className="flex flex-wrap gap-2" role="tablist" aria-label={t("tabs.label")}>
            {(["settlement", "offense", "defense", "overview"] as const).map((k) => (
              <button
                key={k}
                type="button"
                role="tab"
                aria-selected={tab === k}
                onClick={() => setTab(k)}
                className={`${chip} aria-selected:border-accent aria-selected:bg-accent/10`}
              >
                {t(`tabs.${k}`)}
              </button>
            ))}
          </div>

          {tab === "overview" && (
            <div className="grid gap-6 lg:grid-cols-2">
              <div className={card}>
                <h3 className="kicker">{t("sections.undisputed")}</h3>
                <ul className="mt-4 grid gap-3 text-sm leading-relaxed text-fg-secondary">
                  {room.analysis.undisputedFacts.map((fact, idx) => (
                    <li key={idx} className="border-l-2 border-border pl-3">
                      {fact}
                    </li>
                  ))}
                </ul>
              </div>
              <div className={card}>
                <h3 className="kicker">{t("sections.contested")}</h3>
                <ul className="mt-4 grid gap-3 text-sm leading-relaxed text-fg-secondary">
                  {room.analysis.contestedIssues.map((issue, idx) => (
                    <li key={idx} className="border-l-2 border-accent pl-3">
                      {issue}
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          )}

          {tab === "offense" && (
            <RoomBrief brief={room.analysis.offense} roleLabel={t("brief.offenseRole")} t={t} />
          )}

          {tab === "defense" && (
            <RoomBrief brief={room.analysis.defense} roleLabel={t("brief.defenseRole")} t={t} />
          )}

          {tab === "settlement" && (
            <div className="grid gap-8">
              <div className="grid gap-5 lg:grid-cols-3">
                {room.analysis.options.map((opt) => {
                  const isMine = room.myDecision === "accepted" && room.myOptionId === opt.id;
                  const isAgreed = room.agreedOptionId === opt.id;
                  return (
                    <article
                      key={opt.id}
                      className={`${card} flex flex-col justify-between gap-4 ${
                        isAgreed || opt.recommended ? "border-accent bg-surface-public" : ""
                      }`}
                    >
                      <div>
                        <span className="kicker">
                          {isAgreed
                            ? tr("agreedBadge")
                            : opt.recommended
                              ? t("sections.recommended")
                              : t("sections.alternative")}
                        </span>
                        <h3 className="mt-2 text-lg font-semibold text-fg-primary">{opt.label}</h3>
                        <p className="mt-2 text-sm text-fg-secondary">{opt.summary}</p>
                        <ul className="mt-4 grid gap-2 border-t border-border-subtle pt-4 text-sm text-fg-primary">
                          {opt.terms.map((term, i) => (
                            <li key={i}>• {term}</li>
                          ))}
                        </ul>
                      </div>
                      <div className="grid gap-3 border-t border-border-subtle pt-3">
                        <p className="text-xs leading-relaxed text-fg-secondary">{opt.rationale}</p>
                        {room.status !== "settled" && (
                          <button
                            type="button"
                            disabled={deciding}
                            onClick={() => void handleDecision({ decision: "accepted", optionId: opt.id })}
                            className={isMine ? btnQuiet : btnPrimary}
                          >
                            {isMine ? tr("selectedOption") : tr("acceptOption")}
                          </button>
                        )}
                      </div>
                    </article>
                  );
                })}
              </div>

              {room.status === "proposed" && (
                <div className="flex flex-wrap items-center justify-between gap-4 border-t border-border-subtle pt-4">
                  <span className="text-xs text-fg-secondary">{tr("doubleBlindHint")}</span>
                  <button
                    type="button"
                    disabled={deciding}
                    onClick={() => void handleDecision({ decision: "declined" })}
                    className={btnQuiet}
                  >
                    {tr("declineAndEscalate")}
                  </button>
                </div>
              )}

              {room.analysis.solonSources && room.analysis.solonSources.length > 0 && (
                <div className={card}>
                  <h3 className="kicker">{t("sections.solonSources")}</h3>
                  <ul className="mt-4 grid gap-3 text-sm text-fg-secondary">
                    {room.analysis.solonSources.map((src, idx) => (
                      <li key={idx} className="flex flex-wrap items-baseline justify-between gap-2 border-l-2 border-border pl-3">
                        <a
                          href={src.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className={link}
                        >
                          [{src.authority}] {src.title} — {src.heading} ↗
                        </a>
                        {src.sha256 && (
                          <span className="font-mono text-[0.7rem] text-fg-tertiary">
                            sha256:{src.sha256.slice(0, 12)}
                          </span>
                        )}
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              <div className={`${card} bg-surface-public`}>
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border-subtle pb-4">
                  <span className="kicker">{t("sections.draftTitle")}</span>
                  <div className="flex flex-wrap gap-2">
                    <button type="button" onClick={downloadDraft} className={btnQuiet}>
                      {t("actions.downloadDraft")}
                    </button>
                    <button
                      type="button"
                      onClick={() => copyDraft(room.analysis!.agreementDraft)}
                      className={btnPrimary}
                    >
                      {copiedDraft ? t("actions.copiedDraft") : t("actions.copyDraft")}
                    </button>
                  </div>
                </div>
                <pre className="mt-5 whitespace-pre-wrap font-sans text-sm leading-relaxed text-fg-primary">
                  {room.analysis.agreementDraft}
                </pre>
              </div>
            </div>
          )}
        </section>
      )}
    </div>
  );
}

function RoomBrief({
  brief,
  roleLabel,
  t,
}: {
  brief: SettlementBrief;
  roleLabel: string;
  t: ReturnType<typeof useTranslations<"Settlement">>;
}) {
  return (
    <div className="grid gap-6">
      <div className={`${card} bg-surface-public`}>
        <div className="kicker">
          {roleLabel} · {brief.party}
        </div>
        <h3 className="mt-2 text-xl font-semibold text-fg-primary">{brief.headline}</h3>
        <p className="mt-3 text-sm text-fg-secondary">
          <strong className="text-fg-primary">{t("brief.requested")}:</strong> {brief.requestedRemedy}
        </p>
      </div>
      <div className="grid gap-6 lg:grid-cols-[2fr_1fr]">
        <div className={card}>
          <h4 className="kicker">{t("brief.arguments")}</h4>
          <ol className="mt-4 grid gap-5">
            {brief.strongestArguments.map((arg, idx) => (
              <li key={idx} className="border-l-2 border-border pl-4">
                <p className="font-medium text-fg-primary">{arg.claim}</p>
                <p className="mt-1 text-sm text-fg-secondary">{arg.basis}</p>
              </li>
            ))}
          </ol>
        </div>
        <div className={card}>
          <h4 className="kicker">{t("brief.vulnerabilities")}</h4>
          <ul className="mt-4 grid gap-3 text-sm leading-relaxed text-fg-secondary">
            {brief.vulnerabilities.map((v, idx) => (
              <li key={idx} className="border-l-2 border-accent pl-3">
                {v}
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}
