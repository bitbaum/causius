# Causius

Causius is a marketplace with people in the loop and a case-management tool,
for individuals and for lawyers and firms. Start with what happened or bring a
document. Causius gives legal information, organises the evidence, checks the
facts, prepares a reply and keeps track of what happens next, and it connects
the matter to the right people. Providers list whatever credentials they have;
the person who owns the matter chooses who helps, and decides what gets shared.
The marketplace is open; on 2026-12-28 nobody is listed in it yet.

Mission: help more people get the legal help that fits their matter, by giving
them information, giving lawyers and firms a better tool, and always connecting
them to the right humans. Vision: a place where anyone with something real to
offer can advise and help, where every credential says plainly whether it was
checked, and where a lawyer is one step away when a matter needs one. (The
published problem, solution, mission and vision live in the Loki project
profile; see "Where it sits".)

Set up for Switzerland and Liechtenstein today; built to be jurisdiction-aware,
with each matter recording its jurisdiction.

A billing dispute might take one clear question to support. Formal proceedings
can require source-backed legal research, deadline tracking, and a lawyer
checked against the register. Read an official letter without an account or
open a matter to keep working on it. See
[Help people resolve disputes](docs/product/dispute-resolution.md) for the
product direction.

Served at [causius.orangecat.ch](https://causius.orangecat.ch).

## Who helps, and what each credential is worth

Anyone may list as a provider, under a name or a pseudonym, with whatever
credentials they have. Causius says one of two things about each credential,
and nothing in between (`lib/helpers/badges.ts`):

| Badge | When | 
| --- | --- |
| **Checked against the register** | A reviewer compared the credential with the public register, and the signed attestation is current. Today that check exists for a bar admission. |
| **As stated by the provider** | Everything else: a credential nobody checked, one still waiting for a reviewer, or one whose attestation has expired. |

A credential a reviewer could not confirm, or one that was withdrawn, is not
shown at all.

| | Does | Does not |
| --- | --- | --- |
| **Causius AI** | Reads, translates, lists what is asked, drafts a reply. Its output is legal information | Give legal advice or represent anyone |
| **A provider** (name or pseudonym, credentials as stated or checked) | Advises and helps: procedure, evidence, forms, filing, translation | Represent anyone in court without a bar admission checked against the register |
| **A lawyer checked against the register** | Advises, helps and represents, in the places where the admission is checked | Appear for court work in places where it is not |

Representation in court is for lawyers entered in the register, so the
directory offers it from register-checked lawyers (`/helpers?court=yes`) and
every other provider's page points there.

## Where it sits

Causius is one product on three planes, like everything else in the fleet
(`bitbaum/fleet` `AGENTS.md` is the authority; this is only how it shows up here):

- **Loki** builds and ships it, and holds its identity. Problem, solution,
  mission and vision live in the Loki project profile; the site renders them
  from the fleet map (`lib/fleet.ts`) and does not author them. `ROADMAP.md` and
  `CHANGELOG.md` in this repository are the public record: Loki ingests them and
  `/roadmap` and `/changelog` read the map back through `bip-kit`.
- **OrangeCat** is its economy, and one way in. Causius has its own accounts
  (`@bitbaum/accountkit/auth`, better-auth): email and password, a sign-in
  link, passkeys, two-step codes — no OrangeCat account needed. "Sign in with
  OrangeCat" is one button among them for people who have one. Helpers will
  offer their work as OrangeCat services and be paid there.
- **Solon** is its governance. Who is admitted as a helper and how a dispute is
  settled are decisions to be taken there.

The footer links to the OrangeCat profile and the Solon organisation only when
the fleet map reports that they exist. Today neither does.

## Stack

The blessed column of fleet `STACK.md`, nothing else:

| Job | Here |
| --- | --- |
| AI | `@bitbaum/ai-kit` `complete()` over the shared free chain; no vendor SDK, no pinned model id |
| A reader's own model | `ai-kit/byok` + `ai-kit/byok-probe`, key kept in the browser only |
| Validation | `zod` (the case file, every request body, the fleet map entry) |
| Rate limiting | `limitkit` |
| Roadmap and changelog | `bip-kit`, from the fleet map |
| i18n | `next-intl`: English (`/en`), German (`/de`), French (`/fr`) |
| Accounts | `@bitbaum/accountkit/auth` (better-auth on Drizzle): password, link, passkeys, 2FA, OrangeCat OIDC with PKCE |
| Conversation | `@bitbaum/chatkit` |
| Search and filters | `@bitbaum/searchkit` (typo-tolerant ranking) and `listkit` (facets in the URL), for the helper directory |
| Attestations | SD-JWT signed with Ed25519 by `node:crypto` (`lib/helpers/attest.ts`); key derived from the master key, published at `/.well-known/jwks.json` |
| Design | `@bitbaum/design-tokens` (tokens.css + the Tailwind preset via `@config`) |
| Data | Postgres on the host, Drizzle (`lib/db/schema.ts`, `drizzle/`), envelope encryption in `lib/crypto.ts` |
| Tests | Vitest, hermetic; the store and the agent run against PGlite, a real Postgres in process |
| Deploy | PR, CI, merge, deploy to the box, Live check |

`@bitbaum/sitekit` is deliberately not used: it renders generated client sites,
and its contract is that they do not wear the fleet's tokens. A fleet product
does, in the grammar Solon uses (`kicker`, `headline-caps`, `btn-frame`).

## What exists today

- `/` what Causius is; `/platform` how it is built and why; `/security` what
  protects a matter; `/ecosystem` the fleet, read from the fleet map
- `/matters` a signed-in person's matters; `/matters/[id]` the workspace: the
  conversation with the agent, deadlines, decisions waiting, documents, privacy
- `/sign-in`, `/sign-up`, `/account` Causius's own accounts: password, link, passkey, two-step codes, OrangeCat
- `/cases/new` intake: paste a letter, add a PDF (read on the server for its text, not kept) or photograph up to four pages, pick translation languages
- `/cases/[id]` the case: deadline, checklist of what is asked, the letter in each
  language, a draft reply, who should look at it, export
- `/cases` cases in this browser, and import of an exported case file
- `/cases/sample` a worked example with invented personal details
- `/settings` your own model
- `/helpers` the directory (searchkit, listkit), `/helpers?court=yes` narrowed
  to lawyers checked against the register; `/helpers/[id]` a profile, with each
  credential's badge, a checked admission's signed attestation and "Ask for help"
- `/helper` your own provider profile, credentials and requests; `/review` the
  staff queue of admissions; `/verify` check any attestation
- `GET /.well-known/jwks.json` the key attestations are signed with
- `/manage` the owner's back office (404 for anyone else): counts, money, growth, compliance
- `/roadmap`, `/changelog` the public record
- `POST /api/analyze` letter in, case file out
- `POST /api/extract-pdf` a PDF in (multipart `file`, 10 MB, 10 pages), its text out; no model, nothing stored or logged. A scan answers `scanned_pdf`
- `POST /api/model/check` does this key work, and which models can it use
- `GET /api/health` is the site up, and can it analyse text and photos without a reader's key
- `POST /api/transcribe` a spoken take to text, on the caller's own Groq key or
  when the caller's payments leave room for its cost (`lib/spend/ledger.ts`;
  no subscription is sold yet); anyone else gets `402 subscribe_or_own_key`
- `GET /api/models` the free models the picker may offer (signed in)
- `/api/helpers`, `/api/helper/…`, `/api/review/…`, `/api/credentials/verify`,
  `/api/matters/[id]/engagements` and `/leave`: the helper side
- `/api/matters/…` create, read, work (`messages`, one agent turn), documents,
  photographed `pages`, items and approvals; every route answers 401 signed out and 404 to anyone
  who is not in the matter

Every page exists in English, German, French and Italian (`/en/…`, `/de/…`,
`/fr/…`, `/it/…`; the list is `i18n/routing.ts`, with why);
`/` opens in the browser's language. An analysis is written in the reader's
language, and a letter can be translated into any of the languages in
`lib/languages.ts`. Causius serves Switzerland and Liechtenstein
(`MARKETS` in `lib/jurisdictions.ts`: one record per country, so adding one is
one record and its words); the agent researches anywhere.

## What does not exist yet

Said plainly, because the pages say it too. `ROADMAP.md` has the order.

- **Helpers are not paid through Causius.** A profile links to where its
  helper is paid (an OrangeCat service or their own page); escrow is planned.
- **A bar admission is the one credential that can be checked, and a person
  checks it.** Every other credential is shown as stated by the provider. A
  reviewer reads the public register; no bar issues credentials of its own yet, so the attestation says
  "Causius checked", not a zero-knowledge proof that needs no one's word.
- **A quick-check case stays in the browser until you move it.** It can become a matter in one step (`lib/matters/from-case.ts`, since 22 October); the case itself is not kept on the server.
- **A helper's messages do not notify anyone.** The other side sees them on
  the matter page; e-mail notices are planned.
- **Approving does not act.** It records the decision; sending or filing is still
  done by the person.
- **The operator holds the master key.** Keys only the owner holds are on the roadmap.

## Configuration

The free analysis runs on whichever of the fleet's shared vendor keys this
deployment has. With none of them, `/api/analyze` answers `503 not_configured`
and the intake page offers your own model or filing by hand.

| Variable | Effect |
| --- | --- |
| `GROQ_API_KEY`, `OPENROUTER_API_KEY` | The shared free chain (Groq, then OpenRouter's `:free` models). Either one switches free analysis on. A photo needs OpenRouter: Groq's free models cannot read images. `GEMINI_API_KEY` is not read: Google bills that key. |
| `CAUSIUS_MODEL` | Optional. Start the chain at this model instead of the front. Only a model of the free chain counts; any other id is ignored, so nobody is served a billed model on our key. |
| `CAUSIUS_GROQ_MODELS` and the like | Optional per-vendor overrides, read by ai-kit's `freeChain("CAUSIUS")`. OpenRouter ids that are not free are dropped. |

Limits (per hour, in memory): 8 free analyses per visitor, 60 on your own key;
30 agent turns per account on the free chain, 200 on your own key.

Matters need the first two; without them `/api/matters` answers `503`.
Accounts need `BETTER_AUTH_SECRET` and the database. The rest is optional:

| Variable | Effect |
| --- | --- |
| `DATABASE_URL` | Postgres. `DATABASE_POOL_MAX` (default 10) caps the pool; a single-connection test Postgres needs 1. |
| `CAUSIUS_MASTER_KEY` | 32 random bytes, base64. Seals every matter's data key. Losing it loses every matter; never rotate it by replacing it. |
| `BETTER_AUTH_SECRET` | 32+ characters. Signs sessions and seals two-step secrets. Without it accounts answer 503. |
| `ORANGECAT_OAUTH_CLIENT_ID`, `ORANGECAT_OAUTH_CLIENT_SECRET`, `ORANGECAT_OAUTH_ISSUER` | Optional. Adds the "Sign in with OrangeCat" button (accountkit). Causius accounts work without it. |
| `RESEND_API_KEY`, `RESEND_FROM` | Optional. With both, addresses are verified and sign-in links work (`@bitbaum/mail-kit`). |

After setting a key on the host, check it end to end:

```sh
curl -s https://causius.orangecat.ch/api/health   # {"ok":true,"analysis":{"text":true,"photo":…}}
pnpm run check:analyze                            # the sample letter through a real model, in every interface language
```

`check:analyze` asserts the deadline and its source sentence and prints the rest
to read. It is not part of CI: it needs a key and the network.

How often the deadline is right is measured on `eval/letters/` (synthetic Swiss
letters in German, French and English, each with its expected deadline):

```sh
pnpm eval:deadlines                      # offline: scores the stored replies in eval/replies/, no model call
pnpm eval:deadlines --url <base> --save  # opt-in: sends each letter to <base>/api/analyze on the free chain, about two hours
```

Scoring counts a letter with no deadline answered with a date as a *false
invention* and reports precision, recall and that rate beside the accuracy; see
`eval/README.md`. An optional private set (`--private <dir>` or
`CAUSIUS_EVAL_PRIVATE_DIR`, default `/opt/causius/shared/eval-private`, answer
key in `answers.json`) is scored on its own and prints only counts and metrics,
never a name, quote or date. `eval-private/` and `eval/private/` are git-ignored;
real letters never go in this repository.

The stored replies that ship are hand-written fixtures (marked as such in each
file), so the offline score checks the scorer, not a model. Only a `--url` run
measures one.

## Privacy and security

Causius handles the most private paperwork people have, so both are designed
in rather than added:

- **Anonymised before it leaves the browser.** `lib/redact.ts` replaces names,
  addresses, AHV and IBAN numbers, phone numbers, e-mail addresses, dates of
  birth and labelled reference numbers with placeholders (`[NAME-1]`). The
  reader sees each replacement, can add their own words and preview the exact
  text sent. The model answers with the placeholders and the browser restores
  the real values. Photos are covered by hand in `components/PhotoRedactor.tsx`;
  the boxes are burnt into the pixels before upload.
- **Quick check: nothing stored on the server.** A letter goes to the model
  provider and the answer comes back; only which model served it is logged.
  Cases, the placeholder table and a reader's own API key live in the browser.
- **Matters: sealed.** Each matter has a data key (AES-256-GCM) sealed by
  `CAUSIUS_MASTER_KEY`; every value is sealed with associated data naming its
  matter and purpose, so it cannot be moved. In the clear: ids, the owner's
  actor id, dates, statuses, the jurisdiction code, sizes. The participant row
  holds a role ("Client"), never a name.
- **Matters: found details are replaced before the agent reads.** Each turn builds one redaction table
  over everything the model will read, with the owner's hidden words and their
  account name; tool arguments and the answer are restored on the server, and
  only for placeholders the model was actually shown (`lib/matters/agent.ts`).
- **Anonymised hand-over.** "Export for a helper" writes the case with every
  personal detail replaced and without the placeholder table.
- **Pseudonymous on every side.** People seeking help, legal assistants and
  lawyers may all appear under a pseudonym; a bar admission is checked
  privately (evidence sealed per credential) and their name, with the
  disclosures that prove it is the checked one, is given to a client on
  engagement. A helper sees a matter with or without the owner's details, as
  the owner chose (`lib/matters/anonymise.ts`, applied in the store).
- **Headers** (`lib/security.ts`, `proxy.ts`): a per-request nonce CSP with
  `strict-dynamic`, `connect-src 'self'` (plus Loki's host while the feedback
  widget is on) and `frame-ancestors 'none'`; HSTS for
  two years; `nosniff`; `Referrer-Policy: no-referrer`; a Permissions-Policy
  that turns off camera, location and payment and keeps the microphone to
  this origin (dictation); same-origin
  opener and resource policies; `no-store` on every API response.
- **Abuse limits** per visitor (`lib/limits.ts`), and strict validation of every
  request body and imported file (zod).

- **A PDF is read on the server, and only there.** `/api/extract-pdf` returns
  its text to the browser, which anonymises it like pasted text before any model
  sees it. Nothing is stored or logged; no model is called.

What is not covered yet, and on the roadmap: photos are not anonymised
automatically (the reader covers them), the free model providers' own data
terms vary, and there has been no independent security review.

This repository is public: **no real person's letter, name or reference number
belongs in it**, including in tests and the sample.

## The case file

`lib/case.ts` defines `CaseFile`, the one shape the analysis produces, the browser
stores and Export writes. `parseCase` validates anything claiming to be one; both the
model's output and an imported file go through it.

## Design

Every colour, face, radius and measure starts in `@bitbaum/design-tokens`,
imported in the layout before `app/theme.css` and `app/globals.css`. **The look
is decided in one file, `app/theme.css`**, which overrides the token package's
knobs: the colours (light and dark), the faces, the corner radius and how a
headline and a call to action are set. "Make it red", "make it more gothic" (a
blackletter `--theme-headline-font`, other case and tracking) and "a different
typeface" are edits to that file and nothing else. `globals.css` defines no
token: only the few shapes Causius repeats, under the same names Solon uses
(`kicker`, `headline`, `headline-caps`, `btn-primary`, `btn-frame`, `field`),
which read those knobs, and the mapping of accountkit's, chatkit's and
bip-kit's variables onto the tokens.

Light by default, dark when the device asks or the reader chooses (the switch in
the header; `lib/theme.ts` sets the class before first paint, with the response's
CSP nonce). `lib/theme.test.ts` reads `theme.css` and fails if a change makes
text, the accent, the label on it or a status colour unreadable (WCAG AA, 4.5:1)
on any surface in either mode, so a look can be tried freely.
`lib/copy-budget.test.ts` holds each page to a word budget (Home is about 240
words): to add copy, cut copy.

It deliberately differs from OrangeCat, Loki and Solon, which are black with one
orange accent: this is for someone holding a letter with a deadline in it, so it
is warm paper, a deep ink-indigo and near-square corners, the look of a document
to be taken seriously. Amber and red are kept clear for a deadline or a problem.
The structure, the tokens and the primitives are the same, so the products still
sit together.

What a capability page says is real is decided in one file,
`lib/capabilities.ts`; pages name capabilities and never state a status.

## Development

```sh
pnpm install
pnpm dev
pnpm run verify          # type-check, lint and tests; CI also builds
pnpm run check:analyze   # needs a vendor key: the sample letter through a real model
pnpm run check:agent     # needs a vendor key: one matter worked by the real agent
pnpm eval:deadlines      # offline deadline accuracy over eval/letters; --url <base> runs it live
```

Merging to `main` deploys: CI must pass, then the shared deploy workflow builds on the box, health-checks and rolls back on failure.

### Account mail maintenance

The `Account mail maintenance` workflow inspects delivery configuration without
printing credentials. Its default action is read-only. When Causius has no
configured sender, `configure` can reuse the existing shared transport only after
the provider confirms the shared sender domain is verified. It changes only the
two mail settings, preserves the rest of the runtime configuration and restarts
the service. Configuring mail enables the shared verification/recovery methods;
existing unverified users retain their IDs and can confirm through the shared
resend flow. Do not mark their addresses verified automatically.

Verify real delivery and the account transition after configuration, then run
`finalize`. `rollback` restores the exact previous configuration only if nothing
has changed since maintenance; it refuses to overwrite a later operator change.
A failed provider check makes no configuration change. This workflow does not
prove delivery by itself; successful controlled receipt is separate evidence.
