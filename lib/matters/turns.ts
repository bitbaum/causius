import { randomUUID } from "node:crypto";
import { and, desc, eq, inArray, lt, sql } from "drizzle-orm";
import type { Env } from "@bitbaum/ai-kit";
import type { Db } from "../db";
import { turns } from "../db/schema";
import type { Locale } from "../../i18n/routing";
import { chainFor, runTurn, type TurnError, type TurnOutcome, type TurnStage } from "./agent";
import { appendMessage, ensureTitle, lockMatter, openMatter } from "./store";

/**
 * Turns: the agent's work on a matter, kept as a row so it outlives the
 * request that asked for it.
 *
 * Found on the live site (6 Dec 2026): the person left the page, the browser
 * closed the request, the request's abort signal reached the model call, and
 * all four turns ended as "No model answered this turn". And a restart, which
 * the box does, lost a turn without a trace. So:
 *
 *  - the request only RECORDS the turn (and the person's message, once) and
 *    answers 202; a runner in the server does the work, never holding the
 *    request or its signal;
 *  - a running turn holds a lease it renews; a runner that dies lets it lapse
 *    and the turn is picked up again (at most MAX_ATTEMPTS times), the tools
 *    being idempotent (lib/matters/store.ts addItem, addDocument, note_fact);
 *  - the turn row says what state the work is in and never what it is about;
 *  - two turns run at a time; the rest wait their turn in the order they came.
 *
 * A person's own model key is never written anywhere: a turn on it waits in
 * this process's memory and, if the process ends, is marked interrupted.
 */

export const MAX_ATTEMPTS = 3;
export const MAX_RUNNING = 2;
const LEASE_MS = 60_000;
/** A failed attempt is tried again after this long: a busy model chain is not hammered. */
const RETRY_DELAY_MS = 8_000;

export type TurnStatus = "queued" | "running" | "done" | "failed" | "cancelled";
export type { TurnStage } from "./agent";

/** What the screens show of a turn. A state, a stage word, a time, a code: never text from the matter. */
export interface TurnState {
  id: string;
  status: TurnStatus;
  stage: TurnStage | null;
  startedAt: string | null;
  /** busy | not_configured | bad_own_model | interrupted | failed | not_found | not_allowed, when failed. */
  error: string | null;
}

const iso = (d: Date | null) => (d ? d.toISOString() : null);
const toState = (r: typeof turns.$inferSelect): TurnState => ({
  id: r.id,
  status: r.status,
  // A row written before round 4 says "researching": the web, then (item 5).
  stage: r.stage === "researching" ? "researching_web" : r.stage,
  startedAt: iso(r.startedAt ?? r.createdAt),
  error: r.error,
});

/** The latest turn of each matter, for the list and the workspace. */
export async function latestTurns(db: Db, matterIds: string[]): Promise<Map<string, TurnState>> {
  const out = new Map<string, TurnState>();
  if (matterIds.length === 0) return out;
  const rows = await db
    .selectDistinctOn([turns.matterId])
    .from(turns)
    .where(inArray(turns.matterId, matterIds))
    .orderBy(turns.matterId, desc(turns.createdAt));
  for (const r of rows) out.set(r.matterId, toState(r));
  return out;
}

export type EnqueueInput = {
  matterId: string;
  sub: string;
  text: string;
  /** The browser's id for this send; the same one twice is one turn and one message. */
  idempotencyKey?: string;
  /** The reader's own model. Held in memory only, never stored. */
  byok?: unknown;
  model?: string;
  locale?: Locale;
  /** The account's display name, never the email. Held in memory only, and only when the asker owns the matter. */
  ownerName?: string | null;
};

export type EnqueueOutcome = { ok: true; turn: TurnState; created: boolean } | { ok: false; error: TurnError };

export interface RunnerOptions {
  env: Env;
  /** Turns run at once. */
  concurrency?: number;
  leaseMs?: number;
  retryDelayMs?: number;
  /** Passed on to every run: tests inject the model, the clock and the tools here. */
  run?: Partial<Parameters<typeof runTurn>[0]>;
}

export class TurnRunner {
  private readonly active = new Map<string, AbortController>();
  /** Own keys of queued and running turns: this process's memory, nowhere else. */
  private readonly keys = new Map<string, unknown>();
  private readonly names = new Map<string, string>();
  private readonly timers = new Set<ReturnType<typeof setTimeout>>();
  private pumping = false;
  private dead = false;
  private sweeper: ReturnType<typeof setInterval> | undefined;

  constructor(
    private readonly db: Db,
    private readonly master: Buffer,
    private readonly options: RunnerOptions,
  ) {}

  private get concurrency() {
    return this.options.concurrency ?? MAX_RUNNING;
  }
  private get leaseMs() {
    return this.options.leaseMs ?? LEASE_MS;
  }

  /**
   * Record the turn and the person's message, once, and start work. Returns
   * as soon as both are stored: the answer comes later, from the runner.
   */
  async enqueue(input: EnqueueInput): Promise<EnqueueOutcome> {
    const m = await openMatter(this.db, this.master, input.matterId, input.sub);
    if (!m) return { ok: false, error: "not_found" };
    if (m.role === "observer" || m.sharedRoom) return { ok: false, error: "not_allowed" };
    const own = input.byok !== undefined && input.byok !== null;
    const models = chainFor(input.byok, this.options.env, input.model);
    if (typeof models === "string") return { ok: false, error: models };

    const id = randomUUID();
    const result = await this.db.transaction(async (tx) => {
      const matter = await lockMatter(tx, input.matterId);
      if (!matter || matter.roomShared) return null;
      const inserted = await tx
        .insert(turns)
        .values({
          id,
          matterId: input.matterId,
          sub: input.sub,
          idempotencyKey: input.idempotencyKey ?? null,
          model: input.model ?? null,
          locale: input.locale ?? null,
          byok: own,
        })
        .onConflictDoNothing()
        .returning();
      if (inserted.length === 0) return { created: false as const, row: undefined };
      const eventId = await appendMessage(tx as unknown as Db, { ...m, sees: "full" }, { actor: input.sub, role: "user", text: input.text });
      const [row] = await tx.update(turns).set({ messageEventId: eventId }).where(eq(turns.id, id)).returning();
      return { created: true as const, row: row! };
    });
    if (!result) return { ok: false, error: "not_allowed" };
    if (!result.created) {
      // The same send again (a retry, a double tap): the turn that exists is the answer.
      const [existing] = await this.db
        .select()
        .from(turns)
        .where(and(eq(turns.matterId, input.matterId), eq(turns.idempotencyKey, input.idempotencyKey ?? "")));
      return existing ? { ok: true, turn: toState(existing), created: false } : { ok: false, error: "busy" };
    }
    if (own) this.keys.set(id, input.byok);
    if (m.role === "owner" && input.ownerName?.trim()) this.names.set(id, input.ownerName.trim());
    this.kick();
    return { ok: true, turn: toState(result.row), created: true };
  }

  /** Start claiming queued turns, without waiting for them. */
  kick(): void {
    if (this.dead) return;
    void this.pump();
  }

  /** The runner of a server process: sweep for lapsed turns now and then, so one that died is picked up again. */
  start(sweepMs = 30_000): void {
    if (this.sweeper || this.dead) return;
    this.sweeper = setInterval(() => void this.resume().then(() => this.pump()), sweepMs);
    this.sweeper.unref?.();
    void this.resume().then(() => this.pump());
  }

  /**
   * Put back what a dead runner left: a running turn whose lease lapsed goes
   * back in the queue (a turn on an own key cannot, its key is gone: it is
   * marked interrupted), and one that has used all its attempts fails.
   */
  async resume(now = new Date()): Promise<number> {
    const lapsed = and(eq(turns.status, "running"), lt(turns.leaseUntil, now));
    // Turns this process is still running hold their lease by heartbeat; only others lapse.
    const mine = [...this.active.keys()];
    const notMine = mine.length ? sql`${turns.id} not in (${sql.join(mine.map((i) => sql`${i}`), sql`, `)})` : undefined;
    const gone = await this.db
      .update(turns)
      .set({ status: "failed", error: "interrupted", finishedAt: now, leaseUntil: null })
      .where(and(lapsed, notMine, eq(turns.byok, true)))
      .returning({ id: turns.id });
    const exhausted = await this.db
      .update(turns)
      .set({ status: "failed", error: "failed", finishedAt: now, leaseUntil: null })
      .where(and(lapsed, notMine, sql`${turns.attempts} >= ${MAX_ATTEMPTS}`))
      .returning({ id: turns.id });
    const back = await this.db
      .update(turns)
      .set({ status: "queued", leaseUntil: null })
      .where(and(lapsed, notMine))
      .returning({ id: turns.id });
    for (const r of [...gone, ...exhausted]) void this.settle(r.id);
    return back.length + gone.length + exhausted.length;
  }

  /** Stop the person's turn on a matter: the queued ones are cancelled, the running one is told to stop. */
  async cancel(matterId: string, sub: string): Promise<boolean> {
    const m = await openMatter(this.db, this.master, matterId, sub);
    if (!m || m.role === "observer" || m.sharedRoom) return false;
    const rows = await this.db
      .update(turns)
      .set({ status: "cancelled", finishedAt: new Date(), leaseUntil: null })
      .where(and(eq(turns.matterId, matterId), inArray(turns.status, ["queued", "running"])))
      .returning({ id: turns.id });
    for (const r of rows) {
      this.active.get(r.id)?.abort();
      this.keys.delete(r.id);
    }
    return rows.length > 0;
  }

  /**
   * "Try again" on a failed turn: the same turn, the same message, queued once
   * more with its attempts back at none. A turn on the person's own key cannot
   * (the key was never kept): the screen sends the message again instead.
   */
  async retry(matterId: string, sub: string): Promise<boolean> {
    const m = await openMatter(this.db, this.master, matterId, sub);
    if (!m || m.role === "observer" || m.sharedRoom) return false;
    const [latest] = await this.db.select().from(turns).where(eq(turns.matterId, matterId)).orderBy(desc(turns.createdAt)).limit(1);
    if (!latest || latest.status !== "failed" || latest.byok || latest.messageEventId === null) return false;
    const [again] = await this.db
      .update(turns)
      .set({ status: "queued", attempts: 0, error: null, stage: null, finishedAt: null, leaseUntil: null })
      .where(and(eq(turns.id, latest.id), eq(turns.status, "failed")))
      .returning({ id: turns.id });
    if (again) this.kick();
    return Boolean(again);
  }

  /** A process ending: stop everything and write nothing, as a crash would. Used by tests. */
  kill(): void {
    this.dead = true;
    if (this.sweeper) clearInterval(this.sweeper);
    for (const t of this.timers) clearTimeout(t);
    for (const c of this.active.values()) c.abort();
  }

  /** Wait until nothing runs and nothing waits that this runner could take. For tests and shutdown. */
  async idle(): Promise<void> {
    for (let i = 0; i < 2000; i++) {
      if (this.active.size === 0 && !this.pumping && this.timers.size === 0) {
        const [waiting] = await this.db.select({ n: sql<number>`count(*)::int` }).from(turns).where(eq(turns.status, "queued"));
        if (!waiting || waiting.n === 0 || this.dead) return;
        this.kick();
      }
      await new Promise((r) => setTimeout(r, 10));
    }
  }

  private async claim(): Promise<typeof turns.$inferSelect | undefined> {
    const now = new Date();
    const [row] = await this.db
      .update(turns)
      .set({
        status: "running",
        attempts: sql`${turns.attempts} + 1`,
        startedAt: sql`coalesce(${turns.startedAt}, ${now})`,
        leaseUntil: new Date(now.getTime() + this.leaseMs),
        stage: "reading",
        error: null,
      })
      .where(
        eq(
          turns.id,
          sql`(select id from turns where status = 'queued' order by created_at asc limit 1 for update skip locked)`,
        ),
      )
      .returning();
    return row;
  }

  private async pump(): Promise<void> {
    if (this.pumping || this.dead) return;
    this.pumping = true;
    try {
      while (!this.dead && this.active.size < this.concurrency) {
        const row = await this.claim();
        if (!row) break;
        const controller = new AbortController();
        this.active.set(row.id, controller);
        void this.work(row, controller).finally(() => {
          this.active.delete(row.id);
          this.keys.delete(row.id);
          this.names.delete(row.id);
          if (!this.dead) this.kick();
        });
      }
    } finally {
      this.pumping = false;
    }
  }

  private async work(row: typeof turns.$inferSelect, controller: AbortController): Promise<void> {
    const beat = setInterval(
      () =>
        void this.db
          .update(turns)
          .set({ leaseUntil: new Date(Date.now() + this.leaseMs) })
          .where(and(eq(turns.id, row.id), eq(turns.status, "running")))
          .catch(() => undefined),
      Math.max(10, Math.floor(this.leaseMs / 3)),
    );
    const finish = async (status: TurnStatus, error: string | null) => {
      if (this.dead) return;
      // Only a turn still running is ended by its own work: a cancel already said cancelled.
      await this.db
        .update(turns)
        .set({ status, error, finishedAt: new Date(), leaseUntil: null })
        .where(and(eq(turns.id, row.id), eq(turns.status, "running")));
    };
    try {
      let byok: unknown;
      if (row.byok) {
        byok = this.keys.get(row.id);
        // The key lived in the process that took it, and that process is gone.
        if (byok === undefined) return await finish("failed", "interrupted");
      }
      let outcome: TurnOutcome | undefined;
      let failure: unknown;
      try {
        outcome = await runTurn({
          db: this.db,
          master: this.master,
          matterId: row.matterId,
          sub: row.sub,
          text: "",
          userMessageAppended: true,
          byok,
          model: row.model ?? undefined,
          locale: (row.locale as Locale | null) ?? undefined,
          ownerName: this.names.get(row.id),
          env: this.options.env,
          signal: controller.signal,
          lastAttempt: row.attempts >= MAX_ATTEMPTS,
          onStage: (stage) => {
            if (!this.dead)
              void this.db.update(turns).set({ stage }).where(and(eq(turns.id, row.id), eq(turns.status, "running"))).catch(() => undefined);
          },
          ...this.options.run,
        });
      } catch (error) {
        failure = error;
      }
      if (this.dead) return;
      if (controller.signal.aborted || (outcome?.ok === false && outcome.error === "cancelled")) {
        await finish("cancelled", null);
      } else if (outcome?.ok) {
        await finish("done", null);
      } else {
        const code = outcome && !outcome.ok ? outcome.error : "failed";
        // Not found, not allowed, a bad own model or no configuration will not change on a retry.
        const final = code === "not_found" || code === "not_allowed" || code === "bad_own_model" || code === "not_configured" || row.byok || row.attempts >= MAX_ATTEMPTS;
        if (failure) console.warn(`[turn] attempt ${row.attempts} failed: ${failure instanceof Error ? failure.name : "error"}`);
        if (final) await finish("failed", code === "busy" ? "busy" : code);
        else await this.retryLater(row.id);
      }
      if (!this.dead && (outcome?.ok || controller.signal.aborted || row.attempts >= MAX_ATTEMPTS || row.byok)) await this.settle(row.id);
    } finally {
      clearInterval(beat);
    }
  }

  /** Back to the queue after a pause. */
  private async retryLater(id: string): Promise<void> {
    await this.db.update(turns).set({ status: "queued", leaseUntil: null, stage: null }).where(and(eq(turns.id, id), eq(turns.status, "running")));
    const timer = setTimeout(() => {
      this.timers.delete(timer);
      this.kick();
    }, this.options.retryDelayMs ?? RETRY_DELAY_MS);
    timer.unref?.();
    this.timers.add(timer);
  }

  /** A turn that ended for good leaves its matter named. */
  private async settle(id: string): Promise<void> {
    const [row] = await this.db.select().from(turns).where(eq(turns.id, id));
    if (!row || (row.status !== "done" && row.status !== "failed" && row.status !== "cancelled")) return;
    const m = await openMatter(this.db, this.master, row.matterId, row.sub).catch(() => null);
    if (m) await ensureTitle(this.db, { ...m, sees: "full" }).catch(() => undefined);
  }
}

// — One runner per server process ————————————————————————————————————————————

let shared: TurnRunner | undefined;

/** The server's runner, created on first use and started with its sweep. */
export function turnRunner(db: Db, master: Buffer, env: Env): TurnRunner {
  if (!shared) {
    shared = new TurnRunner(db, master, { env });
    shared.start();
  }
  return shared;
}

/** For tests: forget the shared runner. */
export function resetTurnRunner(): void {
  shared?.kill();
  shared = undefined;
}
