import { card } from "@/components/ui";

export interface PillarsCopy {
  kicker: string;
  title: string;
  cards: { title: string; body: string }[];
}

/**
 * "Open access, verifiable trust." and the four things the platform is built
 * on. One section for two pages: /for-lawyers shows each card with its text,
 * /helpers (the directory a visitor reads) shows the title and the four card
 * titles only, because depth lives one click away (copy budget).
 */
export function Pillars({ copy, bodies = true, className = "" }: { copy: PillarsCopy; bodies?: boolean; className?: string }) {
  return (
    <section data-section="pillars" className={className}>
      <div className="kicker">{copy.kicker}</div>
      <h2 className="headline-caps mt-4 max-w-3xl text-3xl sm:text-4xl">{copy.title}</h2>
      <div className={`fab-gutter mt-10 grid gap-6 ${bodies ? "md:grid-cols-2" : "sm:grid-cols-2 lg:grid-cols-4"}`}>
        {copy.cards.map((c, i) => (
          <article key={c.title} className={`${card} bg-surface-overlay grid gap-3`}>
            <span className="font-mono text-xs text-fg-tertiary">0{i + 1}</span>
            <h3 className="text-xl font-semibold text-fg-primary">{c.title}</h3>
            {bodies && <p className="text-sm leading-relaxed text-fg-secondary">{c.body}</p>}
          </article>
        ))}
      </div>
    </section>
  );
}
