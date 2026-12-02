import { getTranslations } from "next-intl/server";
import { shell } from "@/components/ui";
import { Link } from "@/i18n/navigation";
import { loadRoadmap, type RoadmapSection } from "@/lib/roadmap";
import { FLEET_PROFILE_URL } from "@/lib/fleet";
import { ROUTES } from "@/lib/routes";

/**
 * The roadmap, with progress counted from ROADMAP.md (lib/roadmap.ts): ticked
 * items over all items, per section and overall. Sage means done, nothing else
 * on this page is coloured. The item text is the operator's own words, in
 * English, with a line saying so (Records.englishOnly).
 */
function Bar({ done, total, label }: { done: number; total: number; label: string }) {
  const pct = total > 0 ? (done / total) * 100 : 0;
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={total}
      aria-valuenow={done}
      className="h-1.5 w-full overflow-hidden rounded-full bg-surface-raised"
    >
      <div
        className="h-full rounded-full bg-status-positive motion-safe:transition-[width] motion-safe:duration-200"
        style={{ width: `${pct}%` }}
      />
    </div>
  );
}

export async function RoadmapView() {
  const t = await getTranslations("Records");
  const roadmap = await loadRoadmap();
  const note = t("englishOnly");

  const groups: { name: string; sections: RoadmapSection[] }[] = [];
  for (const s of roadmap?.sections ?? []) {
    const last = groups[groups.length - 1];
    if (last && last.name === s.group) last.sections.push(s);
    else groups.push({ name: s.group, sections: [s] });
  }
  const groupName = (g: string) => (g === "Now" || g === "Next" || g === "Later" ? t(`groups.${g}`) : g);

  return (
    <main className={`${shell} py-10 sm:py-14`}>
      <header className="max-w-prose">
        <h1 className="headline text-4xl sm:text-5xl">{t("roadmap")}</h1>
        {roadmap && roadmap.total > 0 && (
          <div className="mt-6 grid gap-2">
            <p className="font-mono text-sm text-fg-secondary">
              {t("roadmapOverall", { done: roadmap.done, total: roadmap.total })}
              {roadmap.percent !== null && ` · ${roadmap.percent}%`}
            </p>
            <Bar done={roadmap.done} total={roadmap.total} label={t("roadmapOverall", { done: roadmap.done, total: roadmap.total })} />
          </div>
        )}
        <p className="mt-5 text-sm text-fg-secondary">{t("roadmapNote")}</p>
        {note && <p className="mt-1 text-sm text-fg-secondary">{note}</p>}
      </header>

      {!roadmap || roadmap.total === 0 ? (
        <p role="status" className="mt-10 text-fg-secondary">
          {t("roadmapUnavailable")}
        </p>
      ) : (
        groups.map((g) => (
          <section key={g.name} className="mt-12">
            <h2 className="kicker">{groupName(g.name)}</h2>
            <ol className="mt-4 grid gap-8">
              {g.sections.map((s) => (
                <li key={s.id} id={s.id} className="grid gap-3">
                  <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                    <h3 className="text-xl font-semibold tracking-tight">{s.title}</h3>
                    <span className="font-mono text-xs text-fg-tertiary">
                      {t("roadmapSection", { done: s.done, total: s.total })}
                    </span>
                  </div>
                  <Bar done={s.done} total={s.total} label={`${s.title}: ${t("roadmapSection", { done: s.done, total: s.total })}`} />
                  <ul className="grid gap-1.5 text-sm">
                    {s.items.map((i, n) => (
                      <li key={n} className="flex gap-3">
                        <span
                          aria-hidden="true"
                          className={i.done ? "w-4 shrink-0 text-status-positive" : "w-4 shrink-0 text-fg-muted"}
                        >
                          {i.done ? "✓" : "○"}
                        </span>
                        <span className={i.done ? "text-fg-secondary" : "text-fg-primary"}>
                          <span className="sr-only">{i.done ? t("roadmapDone") : t("roadmapOpen")}: </span>
                          {i.text}
                        </span>
                      </li>
                    ))}
                  </ul>
                </li>
              ))}
            </ol>
          </section>
        ))
      )}

      <p className="mt-14 flex flex-wrap gap-x-6 text-sm">
        <Link href={ROUTES.changelog} className="text-link inline-flex min-h-11 items-center">
          {t("changelog")}
        </Link>
        <a href={FLEET_PROFILE_URL} className="text-link inline-flex min-h-11 items-center">
          {t("profile")}
        </a>
      </p>
    </main>
  );
}
