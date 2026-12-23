"use client";

import { jurisdictionFromText, jurisdictionLabel } from "@/lib/jurisdictions";
import { useLocale, useTranslations } from "next-intl";
import { useState, type ReactNode } from "react";
import { Link } from "@/i18n/navigation";
import { formatDate, type CaseFile } from "@/lib/case";
import { anonymisedCase } from "@/lib/case-export";
import { resolveDeadlineSource, splitAtQuote, type DeadlineSource } from "@/lib/deadline";
import { dayWithWeekday } from "@/lib/plan";
import { ROUTES } from "@/lib/routes";
import { useToday } from "@/lib/store";
import { CalendarButton, CountdownText, LawSource, SourceLabel } from "./DeadlineBits";
import { btnQuiet, card, eyebrow, link } from "./ui";

interface Props {
  data: CaseFile;
  /** Absent for the read-only sample. */
  onChange?: (next: CaseFile) => void;
  onDelete?: () => void;
  onSaveCopy?: () => void;
  /** The next step, under the deadline: opening the check as a matter. */
  next?: ReactNode;
}

/**
 * The deadline is the most consequential thing on the page and the one a model
 * is most able to get wrong. So it is never shown bare: it says where it comes
 * from, exactly one of the letter (with the sentence it was read from, which is
 * also marked in the letter below), the law, or the person. The countdown is
 * red only when it has passed.
 */
function Deadline({ deadline, source, title, passed = [] }: { deadline: string; source: DeadlineSource; title: string; passed?: { date: string; quote: string }[] }) {
  const t = useTranslations("Case");
  const locale = useLocale();
  const today = useToday();
  return (
    <div className="rounded-control border border-accent px-5 py-4">
      <p className={eyebrow}>{t("replyBy")}</p>
      <p className="mt-1.5 text-2xl font-semibold tracking-tight">{formatDate(deadline, locale)}</p>
      <p className="mt-1 text-sm text-fg-secondary">
        <CountdownText due={deadline} today={today} />
      </p>
      {passed.map((p) => (
        <p key={p.date} className="mt-1 text-sm text-fg-secondary">
          {t("passedDeadline", { date: dayWithWeekday(p.date, locale, formatDate(p.date, locale)) })} <span className="italic">&laquo;{p.quote}&raquo;</span>
        </p>
      ))}
      <p className="mt-2">
        <SourceLabel source={source} />
      </p>
      {source.kind === "letter" && (
        <>
          <figure className="mt-3 border-t border-border-subtle pt-3 text-sm">
            <figcaption className="text-fg-secondary">{t("deadlineSource")}</figcaption>
            <blockquote className="mt-1 italic">&laquo;{source.quote}&raquo;</blockquote>
          </figure>
          <p className="mt-3 text-xs leading-relaxed text-fg-secondary">{t("checkDeadline")}</p>
        </>
      )}
      {source.kind === "law" && <LawSource source={source} />}
      <div className="mt-4">
        <CalendarButton due={deadline} title={title} />
      </div>
    </div>
  );
}

/** The letter, with the deadline's sentence marked where it is found. */
function LetterText({ text, quote }: { text: string; quote?: string }) {
  const { before, mark, after } = splitAtQuote(text, quote);
  if (!mark) return <>{text}</>;
  return (
    <>
      {before}
      <mark id="deadline-quote" className="rounded-control bg-accent/15 px-0.5 text-fg-primary underline decoration-accent decoration-2 underline-offset-4">
        {mark}
      </mark>
      {after}
    </>
  );
}

function CopyButton({ text }: { text: string }) {
  const t = useTranslations("Case");
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      className={btnQuiet}
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text);
          setCopied(true);
          setTimeout(() => setCopied(false), 2000);
        } catch {
          // Clipboard blocked: the text is on screen and can be selected.
        }
      }}
    >
      <span aria-live="polite">{copied ? t("copied") : t("copy")}</span>
    </button>
  );
}

function download(data: unknown, name: string) {
  const url = URL.createObjectURL(
    new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }),
  );
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  URL.revokeObjectURL(url);
}



export function CaseView({ data, onChange, onDelete, onSaveCopy, next }: Props) {
  const t = useTranslations("Case");
  const locale = useLocale();
  const [lang, setLang] = useState(0);
  const shown = data.texts[Math.min(lang, data.texts.length - 1)];
  const doneCount = data.asks.filter((a) => a.done).length;
  const deadlineSource = data.deadline
    ? resolveDeadlineSource({ stored: data.deadlineSource, quote: data.deadlineQuote })
    : null;
  // The sentence the deadline was read from, marked in the original letter (the first text).
  const quote = deadlineSource?.kind === "letter" ? deadlineSource.quote : undefined;
  // A case with no analysis at all (filed by hand) has nothing an AI wrote.
  const analysed = Boolean(data.summary || data.asks.length || data.draftReply);

  const facts = (
    [
      ["from", data.authority],
      ["where", jurisdictionLabel(jurisdictionFromText(data.jurisdiction), locale) || data.jurisdiction],
      ["area", data.area],
      ["reference", data.reference],
      ["dated", data.received && formatDate(data.received, locale)],
    ] as const
  ).filter((fact): fact is readonly [(typeof fact)[0], string] => Boolean(fact[1]));

  return (
    <article className="grid gap-10">
      <header className="grid gap-6 lg:grid-cols-[1fr_19rem] lg:items-start">
        <div>
          <h1 className="headline text-3xl sm:text-4xl">
            {data.title}
          </h1>
          {data.summary && (
            <p className="mt-4 max-w-prose leading-relaxed text-fg-secondary">{data.summary}</p>
          )}
          {facts.length > 0 && (
            <dl className="mt-6 grid gap-x-6 gap-y-2 text-sm sm:grid-cols-[8rem_1fr]">
              {facts.map(([key, value]) => (
                <div key={key} className="contents">
                  <dt className="text-fg-secondary">{t(`facts.${key}`)}</dt>
                  <dd className="mb-2 sm:mb-0">{value}</dd>
                </div>
              ))}
            </dl>
          )}
          {analysed && (
            <p className="mt-6 max-w-prose rounded-control border border-border-subtle px-4 py-3 text-sm text-fg-secondary">
              {t("aiNotice")}
            </p>
          )}
        </div>
        <div className="grid gap-4">
          {data.deadline ? (
            <Deadline deadline={data.deadline} source={deadlineSource!} title={data.title} passed={data.passedDeadlines} />
          ) : (
            analysed && (
              <p className="rounded-control border border-accent px-5 py-4 text-sm leading-relaxed">
                {t("noDeadline")}
              </p>
            )
          )}
          {data.consequence && (
            <p className="text-sm leading-relaxed text-fg-secondary">
              <strong className="font-medium text-fg-primary">{t("ifNothing")} </strong>
              {data.consequence}
            </p>
          )}
          {next}
        </div>
      </header>

      {data.asks.length > 0 && (
        <section aria-labelledby="asks">
          <div className="flex flex-wrap items-baseline justify-between gap-3">
            <h2 id="asks" className="text-2xl font-semibold tracking-tight">
              {t("asksTitle")}
            </h2>
            {onChange && (
              <p className="font-mono text-xs text-fg-secondary">
                {t("ready", { done: doneCount, total: data.asks.length })}
              </p>
            )}
          </div>
          <ul className="mt-5 grid gap-3">
            {data.asks.map((ask) => (
              <li key={ask.id} className={card}>
                <label className="flex min-h-11 items-start gap-3.5">
                  <input
                    type="checkbox"
                    className="mt-1 h-5 w-5 shrink-0 accent-[var(--color-accent)]"
                    checked={ask.done}
                    disabled={!onChange}
                    onChange={(e) =>
                      onChange?.({
                        ...data,
                        asks: data.asks.map((a) =>
                          a.id === ask.id ? { ...a, done: e.target.checked } : a,
                        ),
                      })
                    }
                  />
                  <span className={ask.done ? "text-fg-secondary line-through" : ""}>{ask.text}</span>
                </label>
                {ask.evidence.length > 0 && (
                  <ul className="mt-1 flex flex-wrap gap-2 pl-[2.125rem]">
                    {ask.evidence.map((e) => (
                      <li
                        key={e}
                        className="rounded-control border border-border-subtle bg-surface-page px-2.5 py-1 text-xs text-fg-secondary"
                      >
                        {e}
                      </li>
                    ))}
                  </ul>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}

      {shown && (
        <section aria-labelledby="doc">
          <h2 id="doc" className="text-2xl font-semibold tracking-tight">
            {t("letterTitle")}
          </h2>
          {data.texts.length > 1 && (
            <div className="mt-4 flex flex-wrap gap-2" role="group" aria-label={t("language")}>
              {data.texts.map((text, i) => (
                <button
                  key={`${text.lang}-${i}`}
                  type="button"
                  aria-pressed={shown === text}
                  onClick={() => setLang(i)}
                  className={
                    shown === text
                      ? "min-h-11 rounded-control bg-accent px-4 text-sm font-medium text-on-accent"
                      : btnQuiet
                  }
                >
                  {text.label}
                </button>
              ))}
            </div>
          )}
          <div lang={shown.lang} className={`${card} mt-4 whitespace-pre-wrap leading-relaxed`}>
            <LetterText text={shown.text} quote={shown === data.texts[0] ? quote : undefined} />
          </div>
        </section>
      )}

      {data.draftReply && (
        <section aria-labelledby="reply">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 id="reply" className="text-2xl font-semibold tracking-tight">
              {t("draftTitle")}
            </h2>
            <CopyButton text={data.draftReply.text} />
          </div>
          <p className="mt-2 max-w-prose text-sm text-fg-secondary">{t("draftHint")}</p>
          <div
            lang={data.draftReply.lang}
            className={`${card} mt-4 whitespace-pre-wrap font-mono text-sm leading-relaxed`}
          >
            {data.draftReply.text}
          </div>
        </section>
      )}

      {data.notes.length > 0 && (
        <section aria-labelledby="notes">
          <h2 id="notes" className="text-2xl font-semibold tracking-tight">
            {t("notesTitle")}
          </h2>
          <ul className="mt-4 grid max-w-prose list-disc gap-2.5 pl-5 leading-relaxed text-fg-secondary">
            {data.notes.map((n) => (
              <li key={n}>{n}</li>
            ))}
          </ul>
        </section>
      )}

      {analysed && (
        <section aria-labelledby="help" className={`${card} sm:p-8`}>
          <p className={eyebrow}>{t("whoEyebrow")}</p>
          <h2 id="help" className="mt-2 text-2xl font-semibold tracking-tight">
            {t(`tier.${data.recommendedTier}`)}
          </h2>
          {data.tierReason && (
            <p className="mt-2 max-w-prose leading-relaxed text-fg-secondary">{data.tierReason}</p>
          )}
          <p className="mt-2">
            <Link href={ROUTES.helpers} className={`${link} inline-flex min-h-11 items-center`}>
              {t("findHelper")}
            </Link>
          </p>
        </section>
      )}

      <footer className="flex flex-wrap gap-3 border-t border-border-subtle pt-6">
        <button
          type="button"
          className={btnQuiet}
          onClick={() => download(anonymisedCase(data), `causius-${data.id}-anonymised.json`)}
        >
          {t("exportAnon")}
        </button>
        <button
          type="button"
          className={btnQuiet}
          onClick={() => download(data, `causius-${data.id}.json`)}
        >
          {t("export")}
        </button>
        {onSaveCopy && (
          <button type="button" className={btnQuiet} onClick={onSaveCopy}>
            {t("saveCopy")}
          </button>
        )}
        {onDelete && (
          <button
            type="button"
            className={btnQuiet}
            onClick={() => {
              if (window.confirm(t("deleteConfirm"))) onDelete();
            }}
          >
            {t("delete")}
          </button>
        )}
      </footer>
    </article>
  );
}
