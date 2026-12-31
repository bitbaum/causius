import { prepared, type HealthCheck, type Provider } from "@bitbaum/adminkit";
import { growthProvider } from "@bitbaum/adminkit/growth";
import { Numbers } from "@bitbaum/adminkit/numbers/react";
import { Health, Overview, type LinkLike } from "@bitbaum/adminkit/react";
import { sql } from "drizzle-orm";
import { Link } from "@/i18n/navigation";
import { disputes, usage, waitingReviews } from "@/lib/admin/facts";
import { freeAvailability } from "@/lib/analyze";
import { encryptionConfigured } from "@/lib/crypto";
import { getDb } from "@/lib/db";
import { growth } from "@/lib/growth/store";
import { mailConfigured } from "@/lib/mail";
import { releaseCommit } from "@/lib/release";
import { ROUTES } from "@/lib/routes";
import { searchBackend } from "@/lib/search-health";
import { brand } from "@/lib/site";

const shared = { product: brand.name, base: ROUTES.manage, Link: Link as LinkLike };

export async function OverviewScreen({ from }: { from: string | null }) {
  const db = getDb();
  const reviews: Provider = async () => {
    const { count, since } = await waitingReviews(db);
    if (!count) return [];
    return [{
      id: "reviews",
      area: "customers",
      urgency: "now",
      title: count === 1 ? "1 credential waits to be checked." : `${count} credentials wait to be checked.`,
      detail: "Compare each with the public register.",
      act: { label: "Open the review queue", href: ROUTES.review },
      ...(since ? { since } : {}),
    }];
  };
  const write = (segment: "sales" | "partners") =>
    growthProvider(
      async () => {
        const today = await growth(db, from);
        const mine = <T extends { prospect: { segment: string } }>(views: T[]) => views.filter((v) => v.prospect.segment === segment);
        // Posts have their own screen, and are not raised until a lawyer has read them.
        return { ...today, views: mine(today.views), due: mine(today.due), nextPost: null };
      },
      {
        write: (organisation, step) => (step === 0 ? `Write to ${organisation}.` : `Write to ${organisation} again.`),
        writeDetail: "The draft is ready. Read it, change it, send it from your own mail.",
        writeDo: "Read the draft",
        post: "",
        postDetail: "",
        postDo: "",
      },
      segment,
    );
  const [actions, report] = await Promise.all([prepared([reviews, write("sales"), write("partners")]), usage(db).catch(() => null)]);
  const trends = report
    ? [
        { label: "New accounts, 7 days", ...report.joined.week },
        { label: "People active, 7 days", now: report.active.week.now, before: report.active.week.before ?? 0 },
      ]
    : [];
  return <Overview {...shared} actions={actions} trends={trends} emptyAction={{ label: "See where compliance stands", href: "compliance" }} all />;
}

export async function HealthScreen() {
  const reads = await getDb().execute(sql`select 1`).then(() => true, () => false);
  const search = (await searchBackend()) === "ok";
  const commit = releaseCommit();
  const checks: HealthCheck[] = [
    { id: "site", ok: true },
    { id: "data", ok: reads },
    { id: "mail", ok: mailConfigured() },
    { id: "chat", ok: freeAvailability(process.env).text },
    { id: "search", ok: search, name: "Web search", status: search ? "Works." : "Does not answer: the agent cannot look things up." },
    { id: "sealing", ok: encryptionConfigured(), name: "Sealed matters", status: encryptionConfigured() ? "The key is set." : "The key is missing: matters cannot be opened." },
  ];
  return <Health {...shared} checks={checks} support={{ ...(commit ? { version: commit } : {}), errors: [] }} />;
}

export async function NumbersScreen() {
  const [report, counts] = await Promise.all([usage(getDb()).catch(() => null), disputes(getDb()).catch(() => null)]);
  const groups = counts && [
    { title: "Matters", tiles: [["Open", counts.matters.open], ["Waiting", counts.matters.waiting], ["Closed", counts.matters.closed], ["Shared with an advisor", counts.shared]] },
    {
      title: "Settlement rooms",
      tiles: [["Waiting for the other side", counts.rooms.waiting_b], ["Both sides in", counts.rooms.ready], ["Options proposed", counts.rooms.proposed], ["Settled", counts.rooms.settled], ["Declined", counts.rooms.declined]],
    },
  ] as const;
  return (
    <>
      <section className="adk-screen">
        {groups ? (
          groups.map((g) => (
            <div key={g.title} className="adk-block">
              <h2 className="adk-kicker">{g.title}</h2>
              <dl className="adk-tiles">
                {g.tiles.map(([label, n]) => (
                  <div key={label} className="adk-tile">
                    <dt className="adk-secondary">{label}</dt>
                    <dd className="adk-figure">{n}</dd>
                  </div>
                ))}
              </dl>
            </div>
          ))
        ) : (
          <p className="adk-secondary">The counts could not be read just now.</p>
        )}
      </section>
      <div className="adk-block">
        <Numbers report={report} base={ROUTES.manage} who={false} Link={Link as LinkLike} />
      </div>
    </>
  );
}
