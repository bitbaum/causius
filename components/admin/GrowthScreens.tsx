import { results, type ProspectView } from "@bitbaum/adminkit/growth";
import type { FormAction } from "@bitbaum/adminkit/react";
import { getDb } from "@/lib/db";
import { entryOf } from "@/lib/compliance/registry";
import { growth, type RECORDABLE } from "@/lib/growth/store";
import type { Segment } from "@/lib/growth/words";
import { ProspectForm, type CreateProspect } from "./ProspectForm";

type Kind = (typeof RECORDABLE)[number];
const PROBLEMS = {
  "subject-length": "the subject should have two to six words",
  "unfilled-slot": "something in {braces} is still open",
  "no-link": "it has no link",
  "too-many-links": "it has more than one link",
  "too-long": "it is too long",
  markup: "it contains markup",
  empty: "it is empty",
} as const;

/** The drafts are ours and no lawyer has read them: said where they are read. */
function Unreviewed() {
  const { status, gap, closes } = entryOf("marketing");
  if (status !== "not_yet") return null;
  return (
    <p role="note" className="adk-notice adk-danger">
      Not yet compliant: {gap} Before anything goes out: {closes}
    </p>
  );
}

function Record({ subject, kinds, action }: { subject: string; kinds: readonly [Kind, string][]; action: FormAction }) {
  return (
    <form action={action} className="flex flex-wrap gap-2">
      <input type="hidden" name="subject" value={subject} />
      {kinds.map(([kind, label]) => (
        <button key={kind} name="kind" value={kind} className="adk-button">
          {label}
        </button>
      ))}
    </form>
  );
}

function kindsFor({ state, next }: ProspectView): [Kind, string][] {
  if (state.stage === "closed") return [["reopened", "Open again"]];
  const written = state.touches.length > 0;
  return [
    ...(next.kind === "write" ? ([["sent", "I sent it"]] as [Kind, string][]) : []),
    ...(written && state.stage === "contacted" ? ([["replied", "They answered"]] as [Kind, string][]) : []),
    ...(state.stage === "replied" ? ([["meeting", "We agreed to meet"]] as [Kind, string][]) : []),
    ...(["replied", "meeting", "pilot"].includes(state.stage) ? ([["customer", "They said yes"]] as [Kind, string][]) : []),
    ["closed", "Close"],
  ];
}

function whereItStands({ state, next }: ProspectView): string {
  if (next.kind === "write") return next.step === 0 ? "Not written to yet" : `Message ${next.step + 1} of 4 is due`;
  if (next.kind === "wait") return `Next message on ${next.due.slice(0, 10)}`;
  return state.stage === "contacted" ? "Four messages, no answer" : state.stage;
}

function Row({ view, action }: { view: ProspectView; action: FormAction }) {
  const { prospect: p, draft, problems = [] } = view;
  const to = view.state.email ?? p.contact.email ?? "";
  return (
    <li id={`p-${p.id}`} className="adk-rowstack">
      <p className="adk-strong adk-user">{p.organisation}</p>
      <p className="adk-secondary adk-user">
        {[p.contact.name, p.contact.role, p.region].filter(Boolean).join(" · ")}
      </p>
      <p className="adk-secondary">{whereItStands(view)}</p>
      <p className="adk-muted adk-user">
        {p.why}{" "}
        <a href={p.signals[0].url} rel="noreferrer" className="underline">
          Source
        </a>
      </p>
      {draft && (
        <details className="adk-details">
          <summary>Read the draft: {draft.subject}</summary>
          <p className="adk-message adk-user whitespace-pre-line">{draft.body}</p>
          {problems.length > 0 && <p className="adk-danger">Fix first: {problems.map((x) => PROBLEMS[x]).join("; ")}.</p>}
          <a className="adk-button" href={`mailto:${encodeURIComponent(to)}?subject=${encodeURIComponent(draft.subject)}&body=${encodeURIComponent(draft.body)}`}>
            Open in my mail
          </a>
        </details>
      )}
      <Record subject={`prospect:${p.id}`} kinds={kindsFor(view)} action={action} />
    </li>
  );
}

export async function PipelineScreen({ segment, from, locale, create, record }: { segment: Segment; from: string | null; locale: string; create: CreateProspect; record: FormAction }) {
  const { views } = await growth(getDb(), from);
  const mine = views.filter((v) => v.prospect.segment === segment);
  const due = mine.filter((v) => v.next.kind === "write");
  const others = mine.filter((v) => v.next.kind !== "write");
  const r = results(mine.map((v) => v.state));
  const tiles = [["On the list", r.prospects], ["Written to", r.contacted], ["Answered", r.replied], ["Met", r.meetings], [segment === "sales" ? "Customers" : "Partners", r.customers]] as const;
  return (
    <section className="adk-screen">
      <Unreviewed />
      <dl className="adk-tiles">
        {tiles.map(([label, n]) => (
          <div key={label} className="adk-tile">
            <dt className="adk-secondary">{label}</dt>
            <dd className="adk-figure">{n}</dd>
          </div>
        ))}
      </dl>
      {r.contacted > 0 && <p className="adk-secondary adk-note">Answered: {r.rate(r.replied, r.contacted)} of those written to.</p>}
      <div className="adk-block">
        <h2 className="adk-kicker">To write to today ({due.length})</h2>
        {due.length ? <ul className="adk-rows">{due.map((v) => <Row key={v.prospect.id} view={v} action={record} />)}</ul> : <p className="adk-secondary">Nobody. Add an organisation below.</p>}
      </div>
      {others.length > 0 && (
        <div className="adk-block">
          <h2 className="adk-kicker">Everybody else ({others.length})</h2>
          <ul className="adk-rows">{others.map((v) => <Row key={v.prospect.id} view={v} action={record} />)}</ul>
        </div>
      )}
      <div className="adk-block">
        <h2 className="adk-kicker">Add an organisation</h2>
        <ProspectForm segment={segment} locale={locale} create={create} />
      </div>
    </section>
  );
}

export async function MarketingScreen({ record }: { record: FormAction }) {
  const { posts } = await growth(getDb(), null);
  return (
    <section className="adk-screen">
      <Unreviewed />
      <h2 id="posts" className="adk-kicker">
        Posted {posts.filter((p) => p.postedAt).length} of {posts.length}
      </h2>
      <ul className="adk-rows">
        {posts.map(({ post, postedAt }) => (
          <li key={post.id} className="adk-rowstack">
            <p className="adk-strong">
              {post.audience} · LinkedIn · {post.language.toUpperCase()}
            </p>
            <p lang={post.language} className="adk-message adk-user whitespace-pre-line">
              {post.body}
            </p>
            {postedAt ? <p className="adk-secondary">Posted on {postedAt.slice(0, 10)}</p> : <Record subject={`post:${post.id}`} kinds={[["posted", "I posted it"]]} action={record} />}
          </li>
        ))}
      </ul>
    </section>
  );
}
