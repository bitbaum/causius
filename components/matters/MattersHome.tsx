"use client";

import { TURN_POLL_MS } from "@/lib/matters/poll";
import { useLocale, useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";
import { card, chip, field, link } from "@/components/ui";
import { Link, useRouter } from "@/i18n/navigation";
import { headlineDate } from "@/lib/plan";
import { daysBetween } from "@/lib/dates";
import { jurisdictionLabel } from "@/lib/jurisdictions";
import { JurisdictionOptions } from "@/components/JurisdictionOptions";
import type { MatterSummary } from "@/lib/matters/store";
import { API, ROUTES } from "@/lib/routes";
import type { TurnState } from "@/lib/matters/turns";
import { useOwnWords, useToday } from "@/lib/store";
import { workflowById, WORKFLOWS, type WorkflowId } from "@/lib/workflows";
import { IntakeComposer, uploadErrorKey } from "./IntakeComposer";
import { useModelChoice } from "./ModelPicker";
import { uploadStaged, type Staged } from "./staging";

type Listed = MatterSummary & { turn?: TurnState | null };

const running = (turn?: TurnState | null) => turn?.status === "queued" || turn?.status === "running";

export function MattersHome({
  workflow: chosen,
  jurisdiction: chosenPlace,
}: { workflow?: string; jurisdiction?: string } = {}) {
  const t = useTranslations("Matters");
  const locale = useLocale();
  const router = useRouter();
  const ownWords = useOwnWords();
  const [list, setList] = useState<Listed[] | null>(null);
  const today = useToday();
  const [now, setNow] = useState(() => Date.now());
  const [failed, setFailed] = useState<string | null>(null);
  const chat = useTranslations("Chat");
  const choice = useModelChoice();
  // A place named in the link arrives already chosen; the person can still change it.
  const [jurisdiction, setJurisdiction] = useState(chosenPlace ?? "");
  const w = useTranslations("Workflows");
  // A problem picked on the home page arrives in the link, already chosen.
  const [workflow, setWorkflow] = useState<WorkflowId | null>(workflowById(chosen)?.id ?? null);

  // The list, and again every 2 seconds only while a matter is being worked on (a short stage is seen too).
  const anyRunning = list?.some((m) => running(m.turn)) ?? false;
  useEffect(() => {
    let stale = false;
    const load = () =>
      fetch(API.matters)
        .then(async (r) => {
          const body = (await r.json().catch(() => ({}))) as { matters?: Listed[]; error?: string };
          if (stale) return;
          if (r.ok && body.matters) setList(body.matters);
          else if (!list) setFailed(body.error ?? "unknown");
        })
        .catch(() => !stale && !list && setFailed("offline"));
    if (list === null) void load();
    if (!anyRunning) return () => { stale = true; };
    const timer = setInterval(() => { setNow(Date.now()); void load(); }, TURN_POLL_MS);
    return () => {
      stale = true;
      clearInterval(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [anyRunning, list === null]);

  const [startError, setStartError] = useState<string | null>(null);
  // A matter is created once; if attaching fails the person retries into the same one.
  const created = useRef<string | null>(null);
  // One id per send, kept while it is retried: the server makes one turn of the same id.
  const sendKey = useRef<string | null>(null);

  async function start(text: string, staged: Staged[]): Promise<boolean> {
    setFailed(null);
    setStartError(null);
    const words = text.trim() || chat("attachedOnly");
    const key = (sendKey.current ??= crypto.randomUUID());
    const turnFields = { text: words, byok: choice.byok, model: choice.model, locale, idempotencyKey: key };
    try {
      // Words only: the matter and its first turn are made in one request, and the
      // server works the turn whether or not the person stays on the page.
      if (!created.current && staged.length === 0) {
        const r = await fetch(API.matters, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ jurisdiction: jurisdiction || undefined, hide: ownWords, workflow: workflow ?? undefined, ...turnFields }),
        });
        const body = (await r.json().catch(() => ({}))) as { id?: string; error?: string };
        if (!r.ok || !body.id) {
          setFailed(body.error ?? "unknown");
          return false;
        }
        created.current = body.id;
        if (body.error) {
          setFailed(body.error);
          return false;
        }
      } else {
        // With files: the matter first, the files into it, then the first message.
        if (!created.current) {
          const r = await fetch(API.matters, {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ jurisdiction: jurisdiction || undefined, hide: ownWords, workflow: workflow ?? undefined }),
          });
          const body = (await r.json().catch(() => ({}))) as { id?: string; error?: string };
          if (!r.ok || !body.id) {
            setFailed(body.error ?? "unknown");
            return false;
          }
          created.current = body.id;
        }
        if (staged.length) {
          const failure = await uploadStaged(created.current, staged, choice);
          if (failure) {
            setStartError(failure);
            return false;
          }
        }
        const sent = await fetch(API.matterMessages(created.current), {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(turnFields),
        });
        if (!sent.ok) {
          const body = (await sent.json().catch(() => ({}))) as { error?: string };
          setFailed(body.error ?? "unknown");
          return false;
        }
      }
      router.push(ROUTES.matterById(created.current!));
      return true;
    } catch {
      setFailed("offline");
      return false;
    }
  }

  return (
    <div className="grid gap-12">
      <section aria-labelledby="start" className={`${card} grid gap-5 sm:p-8`}>
        <div>
          <h2 id="start" className="text-2xl font-semibold tracking-tight">
            {t("newTitle")}
          </h2>
          <p className="mt-1 max-w-prose text-sm leading-relaxed text-fg-secondary">{t("newLead")}</p>
        </div>
        <IntakeComposer
          onSend={start}
          sending={false}
          placeholder={workflow ? w(`items.${workflow}.ready`) : t("situationPlaceholder")}
          above={
            <>
            <fieldset className="mb-4">
              <legend className="mb-2 text-sm font-medium">{w("pick")}</legend>
              <div className="flex flex-wrap gap-2">
                {WORKFLOWS.map((x) => (
                  <button
                    key={x.id}
                    type="button"
                    aria-pressed={workflow === x.id}
                    onClick={() => setWorkflow((cur) => (cur === x.id ? null : x.id))}
                    className={chip}
                  >
                    {w(`items.${x.id}.name`)}
                  </button>
                ))}
              </div>
            </fieldset>
            <label className="mb-3 grid max-w-md gap-2">
              <span className="text-sm font-medium">{t("where")}</span>
              <select value={jurisdiction} onChange={(e) => setJurisdiction(e.target.value)} className={field}>
                <option value="">{t("whereUnknown")}</option>
                <JurisdictionOptions />
              </select>
            </label>
            </>
          }
        />
        {(failed || startError) && (
          <p role="alert" className="text-sm text-accent">
            {startError ? chat(uploadErrorKey(startError)) : t(`errors.${failed! in ERRORS ? failed : "unknown"}`)}
          </p>
        )}
        <Link href={ROUTES.newCase} className={`${link} inline-flex min-h-11 items-center text-sm`}>
          {t("quickCheck")}
        </Link>
      </section>

      <section aria-labelledby="mine">
        <h2 id="mine" className="text-2xl font-semibold tracking-tight">
          {t("mine")}
        </h2>
        {list === null && !failed && <p className="mt-4 text-sm text-fg-secondary">{t("loading")}</p>}
        {list?.length === 0 && <p className="mt-4 text-sm text-fg-secondary">{t("none")}</p>}
        <ul className="mt-5 grid gap-3">
          {list?.map((m) => (
            <li key={m.id}>
              <Link
                href={ROUTES.matterById(m.id)}
                className={`${card} grid gap-2 transition-colors hover:border-fg-muted sm:grid-cols-[1fr_auto] sm:items-center`}
              >
                <span>
                  <span className="block text-xl font-semibold tracking-tight">{m.title}</span>
                  <span className="mt-1 block text-sm text-fg-secondary">
                    {[m.role === "helper" ? t("helping") : "", m.area, jurisdictionLabel(m.jurisdiction, locale)].filter(Boolean).join(" · ")}
                  </span>
                </span>
                <span className="grid gap-0.5 text-sm sm:text-right">
                  <TurnChip turn={m.turn} now={now} />
                  {m.nextDue && (
                    <span className={nextDueTone(m.nextDue, today)}>
                      {t(m.nextDue.passed ? "passedAgo" : "nextDue", { date: headlineDate(m.nextDue.date, locale), label: m.nextDue.label })}
                    </span>
                  )}
                  {m.pendingApprovals > 0 && (
                    <span className="font-medium">{t("waiting", { count: m.pendingApprovals })}</span>
                  )}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

/** Grey once passed; red only for an open deadline within three days; otherwise the accent. */
function nextDueTone(due: { date: string; passed?: boolean }, today: string | null): string {
  if (due.passed || (today && due.date < today)) return "text-fg-secondary";
  return today && daysBetween(today, due.date) <= 3 ? "font-medium text-status-negative" : "text-accent";
}

/** A calm word for where the work stands. Nothing moves except the clock, and only while it runs. */
function TurnChip({ turn, now }: { turn?: TurnState | null; now: number }) {
  const t = useTranslations("Matters");
  if (!turn || turn.status === "cancelled") return null;
  const secs = turn.startedAt ? Math.max(0, Math.floor((now - Date.parse(turn.startedAt)) / 1000)) : 0;
  const clock = `${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, "0")}`;
  if (turn.status === "done") return <span className="text-fg-secondary">{t("turn.done")}</span>;
  if (turn.status === "failed") return <span className="font-medium">{t("turn.failed")}</span>;
  return (
    <span className="text-fg-secondary" role="status">
      {turn.status === "queued" ? t("turn.queued") : `${t(`turn.${turn.stage ?? "reading"}`)} ${clock}`}
    </span>
  );
}

const ERRORS = { not_configured: 1, sign_in: 1, rate_limited: 1, offline: 1, unknown: 1 };
