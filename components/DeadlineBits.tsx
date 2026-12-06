"use client";

import { useTranslations } from "next-intl";
import {
  countdown,
  countdownTone,
  deadlineIcs,
  icsFileName,
  type DeadlineSource,
} from "@/lib/deadline";
import { btnQuiet } from "./ui";

/**
 * The three small things every deadline carries, on the case page and in a
 * matter: where it comes from (exactly one kind), how many days are left, and
 * a calendar file. Colour has one meaning each: amber is a deadline that comes
 * from the law, red is overdue, and nothing else on a deadline is coloured.
 */

export function SourceLabel({ source }: { source: DeadlineSource }) {
  const t = useTranslations("Deadline");
  const tone = source.kind === "law" ? "text-status-warning" : "text-fg-secondary";
  return (
    <span className={`font-mono text-xs ${tone}`} data-source={source.kind}>
      {t(`source.${source.kind}`)}
    </span>
  );
}

/** For a law deadline: the rule in a line, and the publisher's page it was read from. */
export function LawSource({ source }: { source: Extract<DeadlineSource, { kind: "law" }> }) {
  const t = useTranslations("Deadline");
  return (
    <p className="mt-2 text-sm text-fg-secondary">
      {t("lawLine", {
        period: t(`period.${source.period.unit}`, { amount: source.period.amount }),
        trigger: t(`trigger.${source.trigger}`),
      })}{" "}
      <a href={source.sourceUrl} className="text-link" rel="noreferrer">
        {t("lawLink")}
      </a>
    </p>
  );
}

/**
 * How long is left. Red is the one alarm: an OPEN deadline whose date has gone.
 * A deadline recorded as already passed, or one marked done, is grey; a task is
 * a plan date and never coloured.
 */
export function CountdownText({
  due,
  today,
  className = "",
  kind = "deadline",
  passed = false,
}: {
  due: string;
  today: string | null;
  className?: string;
  kind?: "deadline" | "task";
  /** Recorded as a date that had already gone by. */
  passed?: boolean;
}) {
  const t = useTranslations("Deadline");
  if (!today) return null;
  const c = countdown(due, today);
  const text =
    c.state === "later"
      ? t("daysLeft", { days: c.days })
      : c.state === "tomorrow"
        ? t("tomorrow")
        : c.state === "today"
          ? t("today")
          : t("overdue", { days: c.days });
  const tone =
    c.state !== "overdue"
      ? ""
      : kind === "deadline" && !passed
        ? "font-medium text-status-negative"
        : "text-fg-secondary";
  return <span className={`${tone} ${className}`}>{text}</span>;
}

/** One all-day event with the date and the title the person sees; nothing else leaves the page. */
export function CalendarButton({ due, title }: { due: string; title: string }) {
  const t = useTranslations("Deadline");
  return (
    <button
      type="button"
      className={btnQuiet}
      onClick={() => {
        const url = URL.createObjectURL(
          new Blob([deadlineIcs({ title, due })], { type: "text/calendar;charset=utf-8" }),
        );
        const a = document.createElement("a");
        a.href = url;
        a.download = icsFileName(due);
        a.click();
        URL.revokeObjectURL(url);
      }}
    >
      {t("addToCalendar")}
    </button>
  );
}
