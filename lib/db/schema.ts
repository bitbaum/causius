// Accounts: the same tables in every fleet product (@bitbaum/accountkit/auth).
export * from "@bitbaum/accountkit/auth/schema";
import { user } from "@bitbaum/accountkit/auth/schema";
import { sql } from "drizzle-orm";
import { CREDENTIAL_KINDS, HELPER_KINDS } from "../professions";
import { bigint, boolean, bigserial, date, index, integer, pgTable, primaryKey, text, timestamp, uniqueIndex, uuid } from "drizzle-orm/pg-core";

/**
 * Causius's database. Postgres on the box, through Drizzle (fleet STACK.md).
 *
 * A person is a row in `users` (the shared account tables, re-exported below):
 * email and password, a link, a passkey, or OrangeCat, all optional. Where a
 * column says `*_sub`, it holds that user's id. Before accounts moved here it
 * held the OrangeCat actor id; lib/auth/legacy.ts re-keys those rows when the
 * same person signs in again.
 *
 * WHAT IS PLAIN AND WHAT IS SEALED. Every column named `sealed*` holds
 * ciphertext under the matter's own key (lib/crypto.ts): titles, facts,
 * messages, documents, deadline labels, approval details. What stays plain is
 * only what the database must compare or sort: ids, who takes part, statuses,
 * dates, a jurisdiction code. A dump of this database says that someone has a
 * matter in Zürich with a deadline on 30 October — not what it is about.
 */

export const matters = pgTable(
  "matters",
  {
    id: uuid("id").primaryKey(),
    ownerSub: text("owner_sub").notNull(),
    roomShared: boolean("room_shared").notNull().default(false),
    /** The matter's data key, sealed with the master key. */
    sealedKey: text("sealed_key").notNull(),
    /** { title, summary, area, facts[], hide[] } */
    sealed: text("sealed").notNull(),
    /** ISO 3166 code with an optional subdivision: "CH", "CH-ZH". For matching helpers later. */
    jurisdiction: text("jurisdiction"),
    status: text("status", { enum: ["open", "waiting", "closed"] }).notNull().default("open"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("matters_owner_idx").on(t.ownerSub)],
);

/** Who takes part in a matter. Permission is participation (threadkit's rule). */
export const participants = pgTable(
  "participants",
  {
    matterId: uuid("matter_id")
      .notNull()
      .references(() => matters.id, { onDelete: "cascade" }),
    sub: text("sub").notNull(),
    role: text("role", { enum: ["owner", "helper", "counsel", "advisor", "observer"] }).notNull(),
    /** The name this person goes by in this matter. A pseudonym is normal. */
    alias: text("alias").notNull(),
    /**
     * What this participant is shown. "full" for the owner and for a helper
     * the owner chose to show everything; "anonymised" puts placeholders where
     * the owner's personal details are (lib/helpers/anonymise.ts), in every
     * read the store answers, so no route can forget it.
     */
    sees: text("sees", { enum: ["full", "anonymised"] }).notNull().default("full"),
    addedAt: timestamp("added_at", { withTimezone: true }).notNull().defaultNow(),
    sealedMemberKey: text("sealed_member_key"),
  },
  (t) => [primaryKey({ columns: [t.matterId, t.sub] }), index("participants_sub_idx").on(t.sub)],
);

/**
 * The matter's history, append-only: messages between the person, helpers
 * and the agent, and every step the agent took. Never updated, never deleted
 * except with the whole matter.
 */
export const events = pgTable(
  "events",
  {
    id: bigserial("id", { mode: "number" }).primaryKey(),
    matterId: uuid("matter_id")
      .notNull()
      .references(() => matters.id, { onDelete: "cascade" }),
    at: timestamp("at", { withTimezone: true }).notNull().defaultNow(),
    kind: text("kind", { enum: ["message", "step"] }).notNull(),
    /** A sub, or "agent". */
    actor: text("actor").notNull(),
    sealed: text("sealed").notNull(),
    dedupeKey: text("dedupe_key"),
  },
  (t) => [index("events_matter_idx").on(t.matterId, t.id), uniqueIndex("events_dedupe_idx").on(t.matterId, t.dedupeKey)],
);

/**
 * TURNS: one run of the agent on a matter, kept so it survives a closed tab, a
 * restart and a slow model chain (lib/matters/turns.ts). The row says WHAT
 * state the work is in and never what it is about: the person's words are the
 * matter's own sealed message (`message_event_id`), the stage is one of four
 * words, the error one of a few codes. A person's own model key is never stored:
 * a turn on it (`byok`) is run in the process that took it and, if that
 * process ends, is marked interrupted.
 */
export const turns = pgTable(
  "turns",
  {
    id: uuid("id").primaryKey(),
    matterId: uuid("matter_id")
      .notNull()
      .references(() => matters.id, { onDelete: "cascade" }),
    /** Who asked: the agent works the matter as them. */
    sub: text("sub").notNull(),
    status: text("status", { enum: ["queued", "running", "done", "failed", "cancelled"] }).notNull().default("queued"),
    /** A plain text column: "researching" is a row from before round 4, read as researching_web. */
    stage: text("stage", { enum: ["reading", "researching_law", "researching_web", "drafting", "checking", "researching"] }),
    attempts: integer("attempts").notNull().default(0),
    /** The browser's own id for this send; the same one twice is one turn. */
    idempotencyKey: text("idempotency_key"),
    /** The person's message, stored once as the matter's sealed event. */
    messageEventId: bigint("message_event_id", { mode: "number" }),
    /** A free model the reader picked; and the interface language of the answer. */
    model: text("model"),
    locale: text("locale"),
    byok: boolean("byok").notNull().default(false),
    /** busy | not_configured | bad_own_model | interrupted | failed — a code, never text. */
    error: text("error"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    startedAt: timestamp("started_at", { withTimezone: true }),
    finishedAt: timestamp("finished_at", { withTimezone: true }),
    /** A running turn is held until this time; a runner that dies lets it lapse. */
    leaseUntil: timestamp("lease_until", { withTimezone: true }),
  },
  (t) => [
    index("turns_matter_idx").on(t.matterId, t.createdAt),
    index("turns_status_idx").on(t.status),
    uniqueIndex("turns_idempotency_idx").on(t.matterId, t.idempotencyKey).where(sql`idempotency_key is not null`),
  ],
);

/** Deadlines and tasks. The date is plain so "what is due this week" is one query. */
export const items = pgTable(
  "items",
  {
    id: uuid("id").primaryKey(),
    matterId: uuid("matter_id")
      .notNull()
      .references(() => matters.id, { onDelete: "cascade" }),
    kind: text("kind", { enum: ["deadline", "task"] }).notNull(),
    due: date("due"),
    status: text("status", { enum: ["open", "done"] }).notNull().default("open"),
    /** { label, quote? } */
    sealed: text("sealed").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("items_matter_idx").on(t.matterId), index("items_due_idx").on(t.due)],
);

/**
 * Anything that would leave the matter — sending a letter, filing, sharing
 * with someone, signing, paying — waits here for a person to decide. The agent
 * can propose; it cannot act on the world.
 */
export const approvals = pgTable(
  "approvals",
  {
    id: uuid("id").primaryKey(),
    matterId: uuid("matter_id")
      .notNull()
      .references(() => matters.id, { onDelete: "cascade" }),
    status: text("status", { enum: ["pending", "approved", "rejected"] }).notNull().default("pending"),
    /** { action, summary, documentId? } */
    sealed: text("sealed").notNull(),
    requestedAt: timestamp("requested_at", { withTimezone: true }).notNull().defaultNow(),
    decidedBySub: text("decided_by_sub"),
    decidedAt: timestamp("decided_at", { withTimezone: true }),
  },
  (t) => [index("approvals_matter_idx").on(t.matterId)],
);

/** Documents: the person's own, and drafts the agent wrote. Sealed whole. */
export const documents = pgTable(
  "documents",
  {
    id: uuid("id").primaryKey(),
    matterId: uuid("matter_id")
      .notNull()
      .references(() => matters.id, { onDelete: "cascade" }),
    /** { name, mime, origin: "upload" | "draft" } */
    sealedMeta: text("sealed_meta").notNull(),
    /** The extracted text, sealed. What the agent reads. */
    sealedText: text("sealed_text").notNull(),
    size: integer("size").notNull(),
    createdBySub: text("created_by_sub").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("documents_matter_idx").on(t.matterId)],
);

/**
 * HELPERS: the people (and AI services) who help with a matter. A profile is
 * PUBLIC by design: name or pseudonym, what they do, where and in which
 * languages. So it is plain. What is private about a helper — a lawyer's legal
 * name and register number — lives in `credentials`, sealed.
 *
 * One profile per account: the same account can open matters as a client and
 * help on others as a helper. Which kinds exist and what each may do is
 * lib/professions.ts, not this file.
 */
export const helpers = pgTable(
  "helpers",
  {
    id: uuid("id").primaryKey(),
    sub: text("sub").notNull(),
    kind: text("kind", { enum: HELPER_KINDS }).notNull(),
    /** The public name. A pseudonym is normal. */
    name: text("name").notNull(),
    headline: text("headline").notNull().default(""),
    bio: text("bio").notNull().default(""),
    /** ISO 3166 codes, optionally with a subdivision: "CH", "CH-ZH". */
    jurisdictions: text("jurisdictions").array().notNull().default(sql`'{}'::text[]`),
    areas: text("areas").array().notNull().default(sql`'{}'::text[]`),
    /** BCP 47 primary tags: "de", "fr", "en". */
    languages: text("languages").array().notNull().default(sql`'{}'::text[]`),
    /** Where they are paid: an OrangeCat service, or their own page. */
    serviceUrl: text("service_url"),
    status: text("status", { enum: ["draft", "listed", "paused"] }).notNull().default("draft"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("helpers_sub_idx").on(t.sub), index("helpers_status_idx").on(t.status, t.kind)],
);

/**
 * A claim about a helper that Causius checked, and the signed attestation it
 * issued (lib/helpers/attest.ts). The evidence — legal name, register number,
 * where the register can be read — is sealed under the credential's own key;
 * the public sees only the attestation: "admitted in CH-ZH, checked by
 * Causius", with the name hidden behind a salted digest that the helper can
 * open for a client they choose to work with.
 */
export const credentials = pgTable(
  "credentials",
  {
    id: uuid("id").primaryKey(),
    helperId: uuid("helper_id")
      .notNull()
      .references(() => helpers.id, { onDelete: "cascade" }),
    kind: text("kind", { enum: CREDENTIAL_KINDS }).notNull(),
    jurisdiction: text("jurisdiction").notNull(),
    status: text("status", { enum: ["pending", "verified", "rejected", "revoked"] }).notNull().default("pending"),
    sealedKey: text("sealed_key").notNull(),
    /** { legalName, registerNumber, registerUrl, note } */
    sealedEvidence: text("sealed_evidence").notNull(),
    /** The attestation's selective disclosures, sealed: only the helper may hand them on. */
    sealedDisclosures: text("sealed_disclosures"),
    /** The public, signed attestation (SD-JWT, no disclosures attached). */
    token: text("token"),
    /** Why it was refused, to the helper. Written by a reviewer; names nobody. */
    reviewNote: text("review_note"),
    submittedAt: timestamp("submitted_at", { withTimezone: true }).notNull().defaultNow(),
    reviewedBySub: text("reviewed_by_sub"),
    reviewedAt: timestamp("reviewed_at", { withTimezone: true }),
    expiresAt: timestamp("expires_at", { withTimezone: true }),
  },
  (t) => [index("credentials_helper_idx").on(t.helperId), index("credentials_status_idx").on(t.status)],
);

/**
 * A matter's owner asking a helper for help. Accepted, the helper becomes a
 * participant, seeing what the owner chose. The request is sealed with the
 * MATTER's key: it is part of the matter. A lawyer's disclosure (their legal
 * name, provably the one Causius checked) is sealed there too, on acceptance.
 */
export const engagements = pgTable(
  "engagements",
  {
    id: uuid("id").primaryKey(),
    matterId: uuid("matter_id")
      .notNull()
      .references(() => matters.id, { onDelete: "cascade" }),
    helperId: uuid("helper_id")
      .notNull()
      .references(() => helpers.id, { onDelete: "cascade" }),
    status: text("status", { enum: ["requested", "accepted", "declined", "withdrawn", "ended"] })
      .notNull()
      .default("requested"),
    sees: text("sees", { enum: ["full", "anonymised"] }).notNull().default("anonymised"),
    /** { title, area, message }, already anonymised when `sees` says so. */
    sealedRequest: text("sealed_request").notNull(),
    /** { legalName, attestations: [{ token, disclosures }] }, for a lawyer. */
    sealedDisclosure: text("sealed_disclosure"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    decidedAt: timestamp("decided_at", { withTimezone: true }),
  },
  (t) => [
    index("engagements_matter_idx").on(t.matterId),
    index("engagements_helper_idx").on(t.helperId, t.status),
    // One open request or engagement per matter and helper.
    uniqueIndex("engagements_open_idx")
      .on(t.matterId, t.helperId)
      .where(sql`status in ('requested', 'accepted')`),
  ],
);

/**
 * Two-party sealed settlement rooms: Party A and Party B each hold a distinct
 * capability token (stored only as SHA-256 hex digest). Each party's private
 * statement is sealed under the room's own AES-256-GCM key with party-specific
 * AAD and is never returned to the other side. Only the shared contract,
 * symmetric AI analysis, and mutual agreement status are visible to both.
 */
export const settlementRooms = pgTable(
  "settlement_rooms",
  {
    id: uuid("id").primaryKey(),
    /** The room's data key, sealed with CAUSIUS_MASTER_KEY. */
    sealedKey: text("sealed_key").notNull(),
    /** SHA-256 hex hash of Party A's capability token (plaintext never stored). */
    partyATokenHash: text("party_a_token_hash").notNull(),
    /**
     * SHA-256 hex hash of the invite while `partyBClaimedAt` is null, and of
     * Party B's own token afterwards. Claiming overwrites the invite's hash.
     */
    partyBTokenHash: text("party_b_token_hash").notNull(),
    /** When Party B exchanged the invite for a token of their own. Until then nothing opens Party B's side. */
    partyBClaimedAt: timestamp("party_b_claimed_at", { withTimezone: true }),
    /** Plain lifecycle status: waiting_b -> ready -> proposed -> settled | declined. */
    status: text("status", {
      enum: ["waiting_b", "ready", "proposed", "settled", "declined"],
    })
      .notNull()
      .default("waiting_b"),
    /** Shared context visible to both parties: { title, jurisdiction, contract, partyALabel, partyBLabel }. */
    sealedShared: text("sealed_shared").notNull(),
    /** Party A private submission: { facts, submittedAt }. Never returned to Party B. */
    sealedPartyA: text("sealed_party_a").notNull(),
    /** Party B private submission: { facts, submittedAt }. Null until Party B submits; never returned to Party A. */
    sealedPartyB: text("sealed_party_b"),
    /** Symmetric Offense / Defense / Fair Settlement result once generated. */
    sealedAnalysis: text("sealed_analysis"),
    partyADecision: text("party_a_decision", {
      enum: ["pending", "accepted", "declined"],
    })
      .notNull()
      .default("pending"),
    partyAOptionId: text("party_a_option_id"),
    partyBDecision: text("party_b_decision", {
      enum: ["pending", "accepted", "declined"],
    })
      .notNull()
      .default("pending"),
    partyBOptionId: text("party_b_option_id"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("settlement_rooms_status_idx").on(t.status, t.createdAt)],
);

/** A link identifies a grant. Only its bound AccountKit user may inspect or accept it. */
export const roomInvites = pgTable("room_invites", {
  id: uuid("id").primaryKey(),
  matterId: uuid("matter_id").notNull().references(() => matters.id, { onDelete: "cascade" }),
  /** The one account this invite is for. Null only until the invited address signs up. */
  invitee: text("invitee").references(() => user.id, { onDelete: "cascade" }),
  /** Set when no account had the address yet: only an account that has VERIFIED it may open the invite. */
  inviteeEmail: text("invitee_email"),
  helperId: uuid("helper_id").references(() => helpers.id, { onDelete: "set null" }),
  engagementId: uuid("engagement_id").references(() => engagements.id, { onDelete: "set null" }),
  role: text("role", { enum: ["advisor", "counsel", "observer"] }).notNull(),
  status: text("status", { enum: ["pending", "accepted", "removed", "expired"] }).notNull().default("pending"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
}, (t) => [
  uniqueIndex("room_invites_slot_idx").on(t.matterId).where(sql`status in ('pending', 'accepted')`),
  index("room_invites_invitee_idx").on(t.invitee),
]);

/** Events are inserted in the transaction that changes the grant. */
export const roomAudit = pgTable("room_audit", {
  id: bigserial("id", { mode: "number" }).primaryKey(),
  matterId: uuid("matter_id").notNull(),
  inviteId: uuid("invite_id").notNull(),
  actor: text("actor").notNull(),
  action: text("action", { enum: ["invite", "consent", "accept", "remove", "role_change"] }).notNull(),
  detail: text("detail"),
  at: timestamp("at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [index("room_audit_invite_idx").on(t.inviteId, t.action)]);

/**
 * Contacts with people outside a shared room (lib/matters/contacts.ts). Append-only:
 * an entry is what its rows add up to. What a row says is sealed; the action is not.
 */
export const roomContactLog = pgTable("room_contact_log", {
  id: bigserial("id", { mode: "number" }).primaryKey(),
  matterId: uuid("matter_id").notNull().references(() => matters.id, { onDelete: "cascade" }),
  contactId: uuid("contact_id").notNull(),
  actor: text("actor").notNull(),
  action: text("action", { enum: ["log", "edit", "hide", "show", "ask", "answer"] }).notNull(),
  sealedBody: text("sealed_body").notNull(),
  at: timestamp("at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [index("room_contact_log_matter_idx").on(t.matterId, t.contactId)]);

/**
 * MONEY AND THE BACK OFFICE (lib/spend, lib/admin). None of these tables knows
 * a matter: an account id, an amount, a date. No foreign keys: a payment stays
 * on the books when the account behind it is gone.
 */

/** What a customer paid, one row per payment, keyed by the payment provider's own id. Amounts in millionths of a franc. */
export const customerPayments = pgTable("customer_payments", {
  id: text("id").primaryKey(),
  sub: text("sub").notNull(),
  grossMicro: bigint("gross_micro", { mode: "number" }).notNull(),
  /** What the provider kept, and the VAT owed on it. Net is gross less both. */
  feesMicro: bigint("fees_micro", { mode: "number" }).notNull(),
  vatMicro: bigint("vat_micro", { mode: "number" }).notNull(),
  coversFrom: timestamp("covers_from", { withTimezone: true }).notNull(),
  coversUntil: timestamp("covers_until", { withTimezone: true }).notNull(),
  refundedAt: timestamp("refunded_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [index("customer_payments_sub_idx").on(t.sub, t.coversUntil)]);

/** What billed model calls cost us, one row per call, written BEFORE the call (lib/spend/ledger.ts). */
export const aiSpend = pgTable("ai_spend", {
  id: uuid("id").primaryKey(),
  sub: text("sub").notNull(),
  /** Whose money: the customer's own payments, or the owner's loss budget. */
  source: text("source", { enum: ["paid", "subsidised"] }).notNull(),
  kind: text("kind").notNull(),
  micro: bigint("micro", { mode: "number" }).notNull(),
  state: text("state", { enum: ["spent", "released"] }).notNull().default("spent"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [index("ai_spend_sub_idx").on(t.sub, t.createdAt), index("ai_spend_at_idx").on(t.createdAt)]);

/** The owner's settings: a name and one line of text. Never a secret. */
export const ownerSettings = pgTable("owner_settings", {
  key: text("key").primaryKey(),
  value: text("value").notNull(),
  updatedBy: text("updated_by").notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

/** An organisation the owner wants to talk to. Kept here and never in the repository, which is public. */
export const growthProspects = pgTable("growth_prospects", {
  id: uuid("id").primaryKey(),
  segment: text("segment", { enum: ["sales", "partners"] }).notNull(),
  organisation: text("organisation").notNull(),
  region: text("region").notNull(),
  language: text("language", { enum: ["de", "en"] }).notNull(),
  /** The role first; a name is optional. */
  role: text("role").notNull(),
  name: text("name"),
  email: text("email"),
  /** What was read in public, and where. */
  signal: text("signal").notNull(),
  signalUrl: text("signal_url").notNull(),
  hook: text("hook").notNull(),
  ask: text("ask").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

/** What happened with a prospect or a post, append-only. Where one stands is a fold over it (@bitbaum/adminkit/growth). */
export const growthEvents = pgTable("growth_events", {
  id: bigserial("id", { mode: "number" }).primaryKey(),
  subject: text("subject").notNull(),
  kind: text("kind").notNull(),
  at: timestamp("at", { withTimezone: true }).notNull().defaultNow(),
  actor: text("actor").notNull(),
}, (t) => [index("growth_events_subject_idx").on(t.subject, t.id)]);
