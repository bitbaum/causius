"use client";

import { TURN_POLL_MS } from "@/lib/matters/poll";
import { ChatThread } from "@bitbaum/chatkit/react";
import "@bitbaum/chatkit/styles.css";
import { useLocale, useTranslations } from "next-intl";
import { useCallback, useEffect, useRef, useState } from "react";
import { CalendarButton, CountdownText, LawSource, SourceLabel } from "@/components/DeadlineBits";
import { JurisdictionOptions } from "@/components/JurisdictionOptions";
import { btnPrimary, btnQuiet, card, eyebrow, field, link, summaryText } from "@/components/ui";
import { Link, useRouter } from "@/i18n/navigation";
import { formatDate } from "@/lib/case";
import { resolveDeadlineSource } from "@/lib/deadline";
import { isDraftReply } from "@/lib/matters/draft-reply";
import { DraftView, rewriteChoices } from "./DraftView";
import { toChat } from "./to-chat";
import { patchJurisdiction, pickJurisdiction, type PickState } from "./jurisdiction-pick";
import { allPlanned, dayWithWeekday, emptyDay, isPassed, jumpTo, openFutureDates } from "@/lib/plan";
import { jurisdictionLabel } from "@/lib/jurisdictions";
import { localeNames, toLocale } from "@/i18n/routing";
import type { MatterView, MessageEvent } from "@/lib/matters/store";
import type { TurnState } from "@/lib/matters/turns";
import { API, ROUTES } from "@/lib/routes";
import { useToday } from "@/lib/store";
import { IntakeComposer, uploadErrorKey, useChatLabels } from "./IntakeComposer";
import { CaseSpace } from "./CaseSpace";
import { RoomContacts } from "./RoomContacts";
import type { RoomState } from "@/lib/matters/case-space";
import type { ContactView } from "@/lib/matters/contacts";
import { asRoomRole } from "@/lib/matters/room-policy";
import { DocumentReview } from "./DocumentReview";
import { MatterHelpers } from "./MatterHelpers";
import { useModelChoice } from "./ModelPicker";
import { uploadStaged, type Staged } from "./staging";

type Load = { state: "loading" } | { state: "failed"; error: string } | { state: "ready"; matter: MatterView; room?: RoomState; contacts?: ContactView[] };

/** How often the screen asks how the work is going, while it is going. */
const POLL_MS = TURN_POLL_MS;

/**
 * One matter: the conversation with the agent on the left, everything the
 * matter holds on the right — what is due, what waits for a decision, the
 * documents, and the words kept from any model.
 *
 * The agent's turn runs in the server (lib/matters/turns.ts); this screen only
 * sends the message and then follows the turn's state, so leaving, reloading
 * or closing the tab changes nothing about the work.
 */
export function MatterWorkspace({ id, me, selectedHelper }: { id: string; me: string; selectedHelper?: { id: string; name: string } }) {
  const t = useTranslations("Matter");
  const locale = useLocale();
  const router = useRouter();
  const choice = useModelChoice();
  const chat = useTranslations("Chat");
  const roomText = useTranslations("CaseSpace");
  const labels = useChatLabels();
  const today = useToday();
  const [load, setLoad] = useState<Load>({ state: "loading" });
  const [turn, setTurn] = useState<TurnState | null>(null);
  const [posting, setPosting] = useState(false);
  const [turnError, setTurnError] = useState<string | null>(null);
  const [calendarMonth, setCalendarMonth] = useState(() => new Date());
  const [selectedDate, setSelectedDate] = useState(() => dateKey(new Date()));
  // One id per send, kept while it is retried: the server makes one turn of the same id.
  const sendKey = useRef<string | null>(null);

  const refresh = useCallback(async () => {
    try {
      const r = await fetch(API.matter(id));
      const body = (await r.json().catch(() => ({}))) as { matter?: MatterView; room?: RoomState; contacts?: ContactView[]; turn?: TurnState | null; error?: string };
      if (r.ok && body.matter) {
        setLoad({ state: "ready", matter: body.matter, room: body.room, contacts: body.contacts });
        setTurn(body.turn ?? null);
      } else setLoad({ state: "failed", error: body.error ?? "unknown" });
    } catch {
      setLoad((l) => (l.state === "ready" ? l : { state: "failed", error: "offline" }));
    }
  }, [id]);

  const active = turn?.status === "queued" || turn?.status === "running";
  const sending = posting || active;

  const send = useCallback(
    async (text: string, staged: Staged[] = []): Promise<boolean> => {
      if (!text.trim() && staged.length === 0) return false;
      const words = text.trim() || chat("attachedOnly");
      setPosting(true);
      setTurnError(null);
      const key = (sendKey.current ??= crypto.randomUUID());
      try {
        // What was attached becomes documents first, so this very turn can read it.
        if (staged.length) {
          const failure = await uploadStaged(id, staged, choice);
          if (failure) {
            setTurnError(`upload:${failure}`);
            return false;
          }
          await refresh();
        }
        // Show the message at once; the agent's work follows.
        setLoad((l) =>
          l.state === "ready"
            ? {
                ...l,
                matter: {
                  ...l.matter,
                  events: [
                    ...l.matter.events,
                    { id: -Date.now(), at: new Date().toISOString(), kind: "message", actor: "me", role: "user", text: words },
                  ],
                },
              }
            : l,
        );
        const r = await fetch(API.matterMessages(id), {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ text: words, byok: choice.byok, model: choice.model, locale, idempotencyKey: key }),
        });
        const body = (await r.json().catch(() => ({}))) as { turn?: TurnState; posted?: boolean; error?: string };
        sendKey.current = null;
        if (r.ok && body.turn) setTurn(body.turn);
        else if (!r.ok || !body.posted) setTurnError(body.error === "busy" && choice.byok ? "busy_own" : (body.error ?? "unknown"));
        await refresh();
        return true;
      } catch {
        setTurnError("offline");
        return false;
      } finally {
        setPosting(false);
      }
    },
    [id, locale, choice, chat, refresh],
  );

  const retry = useCallback(
    async (text: string) => {
      setTurnError(null);
      const r = await fetch(API.matterTurnRetry(id), { method: "POST" }).catch(() => null);
      const body = (await r?.json().catch(() => ({}))) as { retried?: boolean } | undefined;
      // A turn on the person's own key was never kept: its message is sent again.
      if (body?.retried) await refresh();
      else await send(text);
    },
    [id, refresh, send],
  );

  const stop = useCallback(async () => {
    await fetch(API.matterTurnCancel(id), { method: "POST" }).catch(() => undefined);
    setTurnError("stopped");
    await refresh();
  }, [id, refresh]);

  // Open the matter.
  useEffect(() => {
    let stale = false;
    fetch(API.matter(id))
      .then(async (r) => {
        const body = (await r.json().catch(() => ({}))) as { matter?: MatterView; room?: RoomState; contacts?: ContactView[]; turn?: TurnState | null; error?: string };
        if (stale) return;
        if (r.ok && body.matter) {
          setLoad({ state: "ready", matter: body.matter, room: body.room, contacts: body.contacts });
          setTurn(body.turn ?? null);
        } else setLoad({ state: "failed", error: body.error ?? "unknown" });
      })
      .catch(() => !stale && setLoad({ state: "failed", error: "offline" }));
    return () => {
      stale = true;
    };
  }, [id]);

  // A shared room also follows new posts and access revocation while it is open.
  const followRoom = load.state === "ready" && Boolean(load.room?.shared || load.room?.pending);

  useEffect(() => {
    if (!active && !followRoom) return;
    const timer = setInterval(() => void refresh(), active ? POLL_MS : 4000);
    return () => clearInterval(timer);
  }, [active, followRoom, refresh]);

  if (load.state === "loading") return <p className="text-sm text-fg-secondary">{t("loading")}</p>;
  if (load.state === "failed") {
    return (
      <div className="py-12">
        <h1 className="text-3xl font-semibold tracking-tight">{t(`load.${load.error === "not_found" ? "not_found" : "failed"}`)}</h1>
        <p className="mt-4">
          <Link href={ROUTES.matters} className={`${link} inline-flex min-h-11 items-center`}>
            {t("backToMatters")}
          </Link>
        </p>
      </div>
    );
  }

  const m = load.matter;
  const room = load.room;
  const isOwner = m.role === "owner";
  const messages = toChat(m.events, (key, values) => t(key as never, values as never), m, me);
  const draftReply = messages.at(-1)?.replies?.find(isDraftReply);
  for (const message of messages) {
    if (message.replies?.some(isDraftReply)) message.replies = [];
  }
  const calendarDays = monthDays(calendarMonth);
  const weekDays = Array.from({ length: 7 }, (_, i) => new Intl.DateTimeFormat(locale, { weekday: "short" }).format(new Date(2024, 0, i + 1)));
  const datedItems = m.items.filter((i) => i.due === selectedDate);
  const undatedItems = m.items.filter((i) => !i.due);
  const planned = allPlanned(m.items, today);
  const dotDays = openFutureDates(m.items, today);
  const empty = emptyDay(m.items, selectedDate);
  const pick = (day: string) => {
    const to = jumpTo(day, { selected: selectedDate, month: calendarMonth });
    setSelectedDate(to.selected);
    setCalendarMonth(to.month);
  };
  const shiftMonth = (amount: number) => {
    const next = new Date(calendarMonth.getFullYear(), calendarMonth.getMonth() + amount, 1);
    setCalendarMonth(next);
    setSelectedDate(dateKey(next));
  };
  const pending = m.approvals.filter((a) => a.status === "pending");
  // The owner and a helper may ask for a draft in their language; an observer may not.
  const canWrite = m.role !== "observer";
  const canManageMatter = canWrite && (!room?.shared || isOwner);
  const canAskAI = canWrite && !room?.shared;
  // Drafts a newer one of the same purpose replaces: kept, collapsed, newest first.
  const earlier = m.documents.filter((d) => d.supersededBy).reverse();
  const lastUser = [...m.events].reverse().find((e): e is MessageEvent => e.kind === "message" && e.role === "user");
  // The real stage of the work, as the server reports it; nothing here is a guess.
  const status = turn?.status === "queued" ? t("working.queued") : t(`working.${turn?.stage ?? "reading"}`);
  const failedCode = turn?.status === "failed" ? turn.error ?? "unknown" : null;
  const shownError = turnError ?? (failedCode && TURN_ERRORS.has(failedCode) ? failedCode : failedCode ? "unknown" : null);

  return (
    <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_22rem]">
      <section aria-labelledby="matter-title" className="min-w-0">
        <nav aria-label={t("workNavigation")} className="mb-5 flex flex-wrap gap-x-5 gap-y-1 text-sm">
          <Link href={ROUTES.matters} className={`${link} inline-flex min-h-11 items-center`}>
            {t("allMatters")}
          </Link>
          <Link href={ROUTES.cases} className={`${link} inline-flex min-h-11 items-center`}>
            {t("myCases")}
          </Link>
        </nav>
        <p className={eyebrow}>{[m.core.area, jurisdictionLabel(m.jurisdiction, locale)].filter(Boolean).join(" · ") || t("newMatter")}</p>
        <h1 id="matter-title" className="mt-2 headline text-3xl sm:text-4xl">
          {m.core.title}
        </h1>
        {isOwner && <JurisdictionPicker id={id} matter={m} onDone={refresh} />}
        {m.core.summary && <p className={summaryText}>{m.core.summary}</p>}

        {room && (isOwner || room.member) && <CaseSpace id={id} state={room} client={isOwner} selectedHelper={selectedHelper} quiet={canAskAI && Boolean(draftReply)} onChange={refresh} />}
        {load.contacts && (
          <RoomContacts
            id={id}
            role={asRoomRole(m.role)}
            contacts={load.contacts}
            documents={m.documents.filter((d) => !d.supersededBy)}
            onChange={refresh}
          />
        )}

        <div className="mt-8">
          <ChatThread
            messages={messages}
            live={sending ? { status } : null}
            onReply={canAskAI ? (text) => void send(text) : undefined}
            onStop={() => void stop()}
            share={room?.shared ? undefined : { title: m.core.title || t("agentName") }}
            empty={<p className="text-sm text-fg-secondary">{t("emptyThread")}</p>}
            labels={labels.thread}
          />
          {shownError && !active && (
            <p role="alert" className="mt-3 rounded-control border border-accent px-4 py-3 text-sm">
              {shownError.startsWith("upload:")
                ? chat(uploadErrorKey(shownError.slice(7)))
                : t(`errors.${TURN_ERRORS.has(shownError) ? shownError : "unknown"}`)}{" "}
              {(shownError === "not_configured" || shownError === "busy" || shownError === "busy_own") && (
                <Link href={ROUTES.ownModel} className={link}>
                  {t("openSettings")}
                </Link>
              )}
              {failedCode && lastUser && canAskAI && (
                <button type="button" className={`${btnQuiet} ml-2`} disabled={posting} onClick={() => void retry(lastUser.text)}>
                  {t("tryAgain")}
                </button>
              )}
            </p>
          )}
          {canAskAI && draftReply && (
            <button type="button" className={`${btnPrimary} mt-4`} disabled={sending} onClick={() => void send(draftReply)}>
              {draftReply}
            </button>
          )}
          {canWrite && (
            <div className="mt-4">
              {room?.shared && <p className="mb-2 text-sm text-fg-secondary">{roomText("aiPaused")}</p>}
              <IntakeComposer
                onSend={(text, staged) => send(text, staged)}
                placeholder={room?.shared ? roomText("writeMessage") : t("composer")}
                privateThread={room?.shared}
                sending={sending}
                onStop={() => void stop()}
              />
            </div>
          )}
        </div>
      </section>

      <aside className="grid content-start gap-5" aria-label={t("panel")}>
        <Panel title={t("due")}>
          {planned.open.length > 0 && (
            <div className="grid gap-1">
              <h3 className="text-sm font-semibold">{t("allPlanned")}</h3>
              <ul className="grid gap-0.5">
                {planned.open.map((i) => (
                  <PlanRow key={i.id} item={i} locale={locale} onPick={pick} />
                ))}
              </ul>
            </div>
          )}
          {planned.passed.length > 0 && (
            <details className="group grid gap-1">
              <summary className="min-h-9 cursor-pointer rounded-control px-2 py-2 text-sm font-semibold text-fg-secondary hover:bg-surface-hover">
                {t("passedGroup", { count: planned.passed.length })}
              </summary>
              <ul className="grid gap-0.5">
                {planned.passed.map((i) => (
                  <PlanRow key={i.id} item={i} locale={locale} onPick={pick} grey />
                ))}
              </ul>
            </details>
          )}
          {planned.done.length > 0 && (
            <details className="group grid gap-1">
              <summary className="min-h-9 cursor-pointer rounded-control px-2 py-2 text-sm font-semibold text-fg-secondary hover:bg-surface-hover">
                {t("doneGroup", { count: planned.done.length })}
              </summary>
              <ul className="grid gap-0.5">
                {planned.done.map((i) => (
                  <PlanRow key={i.id} item={i} locale={locale} onPick={pick} grey done={t("doneTag")} />
                ))}
              </ul>
            </details>
          )}
          <div className="flex items-center justify-between gap-2">
            <button type="button" className={btnQuiet} aria-label={t("previousMonth")} onClick={() => shiftMonth(-1)}>‹</button>
            <h3 className="text-sm font-semibold capitalize">{new Intl.DateTimeFormat(locale, { month: "long", year: "numeric" }).format(calendarMonth)}</h3>
            <button type="button" className={btnQuiet} aria-label={t("nextMonth")} onClick={() => shiftMonth(1)}>›</button>
          </div>
          <div className="grid grid-cols-7 gap-1 text-center" role="group" aria-label={t("calendar")}>
            {weekDays.map((day, i) => <span key={`${day}-${i}`} className="py-1 text-xs text-fg-secondary">{day}</span>)}
            {calendarDays.map((day, i) => day ? (
              <button
                key={day}
                type="button"
                aria-pressed={day === selectedDate}
                aria-label={new Intl.DateTimeFormat(locale, { dateStyle: "full" }).format(new Date(`${day}T12:00:00`))}
                onClick={() => setSelectedDate(day)}
                className={`relative min-h-10 rounded-control text-sm ${day === selectedDate ? "bg-accent text-on-accent" : "hover:bg-surface-hover"}`}
              >
                {Number(day.slice(-2))}
                {dotDays.has(day) && <span aria-hidden="true" className="absolute bottom-1 left-1/2 h-1 w-1 -translate-x-1/2 rounded-full bg-accent" />}
              </button>
            ) : <span key={`blank-${i}`} aria-hidden="true" />)}
          </div>
          <h3 className="border-t border-border-subtle pt-3 text-sm font-semibold">{t("dateItems", { date: formatDate(selectedDate, locale) })}</h3>
          {datedItems.length === 0 && (
            <p className="text-sm text-fg-secondary">
              {empty.kind === "others" ? t("nothingOnDayMore", { count: empty.count }) : t("nothingOnDate")}
            </p>
          )}
          <ul className="grid gap-2">
            {datedItems.map((i) => {
              const source = i.due ? resolveDeadlineSource({ stored: i.source, quote: i.quote }) : null;
              return (
                <li key={i.id}>
                  <label className="flex min-h-11 items-start gap-3">
                    <input
                      type="checkbox"
                      className="mt-1 h-5 w-5 shrink-0 accent-[var(--color-accent)]"
                      checked={i.status === "done"}
                      disabled={!canManageMatter}
                      onChange={async (e) => {
                        await fetch(API.matterItem(id, i.id), {
                          method: "PATCH",
                          headers: { "content-type": "application/json" },
                          body: JSON.stringify({ status: e.target.checked ? "done" : "open" }),
                        });
                        await refresh();
                      }}
                    />
                    <span className={`text-sm ${i.status === "done" ? "text-fg-secondary line-through" : ""}`}>
                      {i.due && (
                        <span className="block font-medium">
                          {dayWithWeekday(i.due, locale, formatDate(i.due, locale))}
                          {" · "}
                          {i.status === "open" ? (
                            <CountdownText due={i.due} today={today} kind={i.kind} passed={isPassed(i, today)} />
                          ) : (
                            t("doneTag")
                          )}
                        </span>
                      )}
                      {i.label}
                      {source && (
                        <span className="mt-1 block">
                          <SourceLabel source={source} />
                        </span>
                      )}
                      {source?.kind === "letter" && <span className="mt-1 block text-xs italic text-fg-secondary">«{source.quote}»</span>}
                      {source?.kind === "law" && <LawSource source={source} />}
                    </span>
                  </label>
                  {i.due && i.status === "open" && (
                    <div className="mb-2 ml-8">
                      <CalendarButton due={i.due} title={i.label} />
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
          {undatedItems.length > 0 && <h3 className="border-t border-border-subtle pt-3 text-sm font-semibold">{t("withoutDate")}</h3>}
          <ul className="grid gap-2">
            {undatedItems.map((i) => (
              <li key={i.id}>
                <label className="flex min-h-11 items-start gap-3">
                  <input type="checkbox" className="mt-1 h-5 w-5 shrink-0 accent-[var(--color-accent)]" checked={i.status === "done"} disabled={!canManageMatter} onChange={async (e) => {
                    await fetch(API.matterItem(id, i.id), { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ status: e.target.checked ? "done" : "open" }) });
                    await refresh();
                  }} />
                  <span className="text-sm">{i.label}</span>
                </label>
              </li>
            ))}
          </ul>
          {canManageMatter && <AddTask id={id} defaultDate={selectedDate} onDone={refresh} onAdded={pick} />}
        </Panel>

        <Panel title={t("decisions")}>
          {pending.length === 0 && <p className="text-sm text-fg-secondary">{t("noDecisions")}</p>}
          <ul className="grid gap-3">
            {pending.map((a) => {
              const doc = m.documents.find((d) => d.id === a.documentId);
              return (
                <li key={a.id} className="grid gap-2 rounded-control border border-accent p-3 text-sm">
                  <span className={eyebrow}>{t(`action.${ACTIONS.has(a.action) ? a.action : "other"}`)}</span>
                  <span>{a.summary}</span>
                  {doc && (
                    <a href={API.matterDocument(id, doc.id)} className={link}>
                      {doc.name}
                    </a>
                  )}
                  {isOwner && (
                    <span className="flex flex-wrap gap-2">
                      <DecideButton id={id} approvalId={a.id} decision="approved" label={t("approve")} onDone={refresh} primary />
                      <DecideButton id={id} approvalId={a.id} decision="rejected" label={t("decline")} onDone={refresh} />
                    </span>
                  )}
                  <span className="text-xs text-fg-secondary">{t("approveNote")}</span>
                </li>
              );
            })}
          </ul>
        </Panel>

        {(!room || (!room.shared && !room.pending && !room.canInvite)) && <MatterHelpers matter={m} me={me} onChange={refresh} allowNew={!room} />}

        <Panel title={t("documents")}>
          <ul className="grid gap-1">
            {m.documents.filter((d) => !d.supersededBy).map((d) => (
              <DocumentRow key={d.id} id={id} doc={d} send={canAskAI ? (message) => void send(message) : undefined} />
            ))}
          </ul>
          {earlier.length > 0 && (
            <details className="group grid gap-1">
              <summary className="min-h-9 cursor-pointer rounded-control px-2 py-2 text-sm font-semibold text-fg-secondary hover:bg-surface-hover">
                {t("earlierVersions", { count: earlier.length })}
              </summary>
              <ul className="grid gap-1">
                {earlier.map((d) => (
                  <DocumentRow key={d.id} id={id} doc={d} send={canAskAI ? (message) => void send(message) : undefined} />
                ))}
              </ul>
            </details>
          )}
          {canManageMatter && <Upload id={id} onDone={refresh} />}
        </Panel>

        {isOwner && <PrivacyPanel id={id} hide={m.core.hide} onDone={refresh} />}

        {isOwner && !room?.shared && (
          <button
            type="button"
            className={`${btnQuiet} justify-self-start`}
            onClick={async () => {
              if (!window.confirm(t("deleteConfirm"))) return;
              await fetch(API.matter(id), { method: "DELETE" });
              router.push(ROUTES.matters);
            }}
          >
            {t("delete")}
          </button>
        )}
      </aside>

      {!room?.shared && <DocumentReview matter={m} onDone={refresh} />}
    </div>
  );
}

function DocumentRow({ id, doc: d, send }: { id: string; doc: MatterView["documents"][number]; send?: (message: string) => void }) {
  const t = useTranslations("Matter");
  const nav = useTranslations("Nav");
  const locale = toLocale(useLocale());
  return (
    <li className="text-sm">
      {d.origin === "draft" ? (
        <DraftView
          name={d.name}
          url={API.matterDocument(id, d.id)}
          labels={{ copy: t("draftCopy"), copied: t("draftCopied"), copyFailed: t("draftCopyFailed"), download: t("draftDownload"), loading: t("draftLoading"), loadFailed: t("draftLoadFailed") }}
          rewrite={
            send
              ? { menuLabel: nav("language"), choices: rewriteChoices(d.name, locale, d.language, send, (l) => t("rewriteIn", { language: localeNames[l] })) }
              : undefined
          }
        />
      ) : (
        <a href={API.matterDocument(id, d.id)} className={`${link} inline-flex min-h-11 items-center`}>
          {d.name}
        </a>
      )}
      <span className="ml-2 text-xs text-fg-secondary">{d.origin === "draft" ? t("draft") : t("uploaded")}</span>
    </li>
  );
}

function PlanRow({ item, locale, onPick, grey = false, done }: { item: MatterView["items"][number]; locale: string; onPick: (day: string) => void; grey?: boolean; done?: string }) {
  return (
    <li>
      <button
        type="button"
        className={`min-h-9 w-full rounded-control px-2 text-left text-sm hover:bg-surface-hover ${grey ? "text-fg-secondary" : ""}`}
        onClick={() => item.due && onPick(item.due)}
        disabled={!item.due}
      >
        <span className="font-medium">{item.due ? dayWithWeekday(item.due, locale, formatDate(item.due, locale)) : "–"}</span>{" "}
        <span className={done ? "line-through" : ""}>{item.label}</span>
        {done && <span className="ml-2 text-xs">{done}</span>}
      </button>
    </li>
  );
}

const ACTIONS = new Set(["send", "file", "sign", "share", "pay"]);
const TURN_ERRORS = new Set(["interrupted", "stopped", "not_configured", "busy", "busy_own", "rate_limited", "bad_own_model", "offline", "not_allowed"]);

/** Where the matter's law is set, by the person: Causius only fills it in from their own words, and says so. */
function JurisdictionPicker({ id, matter, onDone }: { id: string; matter: MatterView; onDone: () => Promise<void> }) {
  const t = useTranslations("Matter");
  // The pick shows at once; the saved value takes over once the background refresh has landed.
  const [state, setState] = useState<PickState | null>(null);
  const shown = state && !state.error ? state.value : (matter.jurisdiction ?? "");
  return (
    <label className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-fg-secondary">
      <span>{t("law")}</span>
      <select
        className={`${field} w-auto max-w-full py-1`}
        value={shown}
        disabled={state?.saving}
        onChange={(e) =>
          void pickJurisdiction({
            previous: matter.jurisdiction ?? "",
            value: e.target.value,
            save: (value) => patchJurisdiction(API.matter(id), value),
            set: setState,
            refresh: async () => {
              await onDone();
              setState(null);
            },
          })
        }
      >
        <option value="">{t("lawNotSet")}</option>
        <JurisdictionOptions />
      </select>
      <span aria-live="polite" className="text-xs">
        {state?.saving ? t("lawSaving") : state?.error ? t("lawSaveFailed") : ""}
      </span>
      {matter.jurisdiction && matter.core.jurisdictionBy === "model" && <span className="text-xs">{t("lawByModel")}</span>}
    </label>
  );
}

function Panel({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className={`${card} grid gap-3`}>
      <h2 className="text-lg font-semibold tracking-tight">{title}</h2>
      {children}
    </section>
  );
}

function DecideButton(props: {
  id: string;
  approvalId: string;
  decision: "approved" | "rejected";
  label: string;
  primary?: boolean;
  onDone: () => Promise<void>;
}) {
  const [busy, setBusy] = useState(false);
  return (
    <button
      type="button"
      disabled={busy}
      className={
        props.primary
          ? "inline-flex min-h-11 items-center rounded-control bg-accent px-4 text-sm font-medium text-on-accent hover:opacity-85 disabled:opacity-50"
          : btnQuiet
      }
      onClick={async () => {
        setBusy(true);
        await fetch(API.matterApproval(props.id, props.approvalId), {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ decision: props.decision }),
        });
        await props.onDone();
        setBusy(false);
      }}
    >
      {props.label}
    </button>
  );
}

function Upload({ id, onDone }: { id: string; onDone: () => Promise<void> }) {
  const t = useTranslations("Matter");
  const [error, setError] = useState<string | null>(null);
  const [failedFile, setFailedFile] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  return (
    <div className="grid gap-1">
      <label className={`${btnQuiet} cursor-pointer justify-self-start focus-within:outline-2`}>
        {busy && progress ? t("uploadingBatch", progress) : busy ? t("uploading") : t("upload")}
        <input
          type="file"
          accept=".pdf,.txt,.md,application/pdf,text/plain,text/markdown"
          multiple
          className="sr-only"
          disabled={busy}
          onChange={async (e) => {
            const files = Array.from(e.target.files ?? []);
            e.target.value = "";
            if (!files.length) return;
            if (files.length > 20) {
              setFailedFile(null);
              setError("too_many_files");
              return;
            }
            setBusy(true);
            setError(null);
            setFailedFile(null);
            let done = 0;
            for (let i = 0; i < files.length; i++) {
              setProgress({ done: i + 1, total: files.length });
              const form = new FormData();
              form.set("file", files[i]!);
              const r = await fetch(API.matterDocuments(id), { method: "POST", body: form }).catch(() => null);
              if (!r?.ok) {
                const body = (await r?.json().catch(() => ({}))) as { error?: string } | undefined;
                setError(body?.error ?? "offline");
                setFailedFile(files[i]!.name);
                break;
              }
              done++;
            }
            if (done) await onDone();
            setBusy(false);
            setProgress(null);
          }}
        />
      </label>
      <p className="text-xs text-fg-secondary">{t("uploadHint")}</p>
      {error && (
        <p role="alert" className="text-xs text-accent">
          {failedFile && t("uploadFileFailed", { name: failedFile })}{" "}
          {t(`uploadErrors.${UPLOAD_ERRORS.has(error) ? error : "unknown"}`)}
        </p>
      )}
    </div>
  );
}
const UPLOAD_ERRORS = new Set(["too_large", "unsupported_type", "scanned_pdf", "unreadable", "rate_limited", "too_many_files"]);

function AddTask({ id, defaultDate, onDone, onAdded }: { id: string; defaultDate: string; onDone: () => Promise<void>; onAdded: (day: string) => void }) {
  const t = useTranslations("Matter");
  const locale = useLocale();
  const [added, setAdded] = useState<string | null>(null);
  const [label, setLabel] = useState("");
  const [dateOverride, setDateOverride] = useState<{ day: string; value: string }>();
  const due = dateOverride?.day === defaultDate ? dateOverride.value : defaultDate;
  const [error, setError] = useState(false);
  const [busy, setBusy] = useState(false);

  return (
    <form
      className="grid gap-2 border-t border-border-subtle pt-3"
      onSubmit={async (e) => {
        e.preventDefault();
        if (!label.trim()) return;
        setBusy(true);
        setError(false);
        try {
          const response = await fetch(API.matterItems(id), {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ label: label.trim(), due: due || null }),
          });
          if (!response.ok) throw new Error("task_add_failed");
          setLabel("");
          setDateOverride(undefined);
          await onDone();
          // Show what was just added: the calendar goes to its day and says so.
          if (due) {
            onAdded(due);
            setAdded(dayWithWeekday(due, locale, formatDate(due, locale)));
          } else setAdded(null);
        } catch {
          setError(true);
        } finally {
          setBusy(false);
        }
      }}
    >
      <label className="grid gap-1 text-sm font-medium">
        {t("taskLabel")}
        <input value={label} onChange={(e) => setLabel(e.target.value)} maxLength={200} required className={field} />
      </label>
      <label className="grid gap-1 text-sm font-medium">
        {t("taskDate")}
        <input type="date" value={due} onChange={(e) => setDateOverride({ day: defaultDate, value: e.target.value })} className={field} />
      </label>
      <p className="text-xs leading-relaxed text-fg-secondary">{t("taskHint")}</p>
      <button type="submit" disabled={busy || !label.trim()} className={`${btnQuiet} justify-self-start`}>
        {busy ? t("addingTask") : t("addTask")}
      </button>
      {error && <p role="alert" className="text-xs text-accent">{t("taskError")}</p>}
      {added && <p role="status" className="text-xs text-fg-secondary">{t("addedFor", { date: added })}</p>}
    </form>
  );
}

function dateKey(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function monthDays(month: Date): (string | null)[] {
  const first = new Date(month.getFullYear(), month.getMonth(), 1);
  const offset = (first.getDay() + 6) % 7;
  const count = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
  return [...Array.from({ length: offset }, () => null), ...Array.from({ length: count }, (_, i) => dateKey(new Date(month.getFullYear(), month.getMonth(), i + 1)))];
}

function PrivacyPanel({ id, hide, onDone }: { id: string; hide: string[]; onDone: () => Promise<void> }) {
  const t = useTranslations("Matter");
  const [draft, setDraft] = useState(hide.join(", "));
  const [saved, setSaved] = useState(false);
  return (
    <section className={`${card} grid gap-3`}>
      <h2 className="text-lg font-semibold tracking-tight">{t("privacy")}</h2>
      <p className="text-sm leading-relaxed text-fg-secondary">{t("privacyLead")}</p>
      <form
        className="grid gap-2"
        onSubmit={async (e) => {
          e.preventDefault();
          const words = draft.split(/[,;\n]/).map((w) => w.trim()).filter((w) => w.length >= 2);
          await fetch(API.matter(id), {
            method: "PATCH",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ hide: words }),
          });
          setSaved(true);
          await onDone();
        }}
      >
        <label className="grid gap-1 text-sm font-medium">
          {t("hideWords")}
          <input value={draft} onChange={(e) => { setDraft(e.target.value); setSaved(false); }} className={field} placeholder={t("hidePlaceholder")} />
        </label>
        <span className="flex items-center gap-3">
          <button type="submit" className={btnQuiet}>
            {t("save")}
          </button>
          <span aria-live="polite" className="text-xs text-fg-secondary">
            {saved && t("saved")}
          </span>
        </span>
      </form>
    </section>
  );
}
