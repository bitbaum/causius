# Changelog

## Unreleased

- Drafting puts the law first. A letter and its rewrites open with the provision the chat names, marked once as not verified when nobody read it, and the chat's answer opens with it too. A letter no longer says you kept, paid or cancelled something you never mentioned, and its placeholders are in its own language. The chat points to the saved letter instead of printing a second one, never shows an internal id, and shows suggested replies as buttons. On a phone, feedback is a line in the menu and covers no text, and the menu no longer runs off the left edge.
- Pages say where Causius is not yet compliant with Swiss law, in one small line that names the gap: the letter check, matters, settlement rooms, the directory, provider pages and the account. It comes from one list of every feature, its status, its legal basis and what closes the gap. The list is our own assessment of 31 December 2026; no licensed lawyer has reviewed it, so nothing in it is marked compliant.
- A model call that costs Causius money now takes its cost from the customer's own payments first: at most 30% of what they paid after fees and VAT. Somebody who pays nothing costs nothing. No subscription is on sale yet.
- A back office for the owner's account: users and disputes as counts, revenue against AI cost per customer, the AI spending limits, sales and partner lists with drafts a person sends, posts to copy, and the compliance list. It never shows who somebody is or anything from a matter; anybody else gets a 404.
- The invite to a two-party settlement room works once. Until now whoever created the room also held a working link to the other side, and could have read its statement or decided in its name. Opening the invite now gives that person a key of their own, which the sender never sees, and the invite stops working. In older rooms the other side's shared link becomes such an invite if nothing was written there yet; otherwise it no longer opens, and a new room is needed.
- More pages say only what is true: settlement texts are sent to our server and stored encrypted, and details we recognise are masked before a model reads them (not "before leaving the browser"); hiding details is good, not perfect; the law from Solon is live for Swiss federal acts and ten Liechtenstein acts; settlement rooms have no delete button yet. The investors page reads Solon's counts live and links what can be checked on the web. The promise of reputation signals is gone, since no plan holds it.
- The pages say only what is true today. Security said "No users table, no passwords" and that a stolen database holds "no names"; it now lists what an account holds (name or pseudonym, email address, password hash) and what a copy of the database would show (account names, email addresses, password hashes, session IP addresses, invite emails, matters as ciphertext with readable dates). "The model never learns who you are" is now "Personal details are replaced before a model reads your text", with the exceptions beside it: photos go as you cover them, voice recordings go unhidden. "Letters and photos are read on your device" now says pasted text is anonymised in the browser, photos go to a model as covered, PDFs are read on the server. Wherever a page promised a connection to an advisor or lawyer, it now says the marketplace is open and empty today. Payment through OrangeCat is marked planned and linked to the roadmap; the investor page marks its market sections as a thesis; "one OrangeCat account opens them all" is now "your OrangeCat account signs you in to Causius". In all four languages.
- Dispute room (still switched off): a timeline of contacts outside the room. Whoever writes to an authority or speaks with the other side writes it down in one line; the client reads it, sees corrections with their earlier versions, and can ask about any entry. Only a register-checked lawyer can hide an entry of their own, and the client reads the reason.
- Letters name the law they rest on, or say it is unverified, and a rewrite keeps a citation already verified in the matter. A letter is signed only with a name you gave; anything missing is a visible [placeholder]. "Rewrite in <language>" never offers the language the draft is in, and answers name documents by title, not by an internal id. On a phone the feedback button no longer covers drafts or the cards on /helpers, and "Se connecter" stays on one line.
- Speaking instead of typing now uses the browser's own speech recognition, in the page's language. Transcription on the server runs only on your own Groq key or for an account with a subscription (not on sale yet); where the browser cannot recognise speech, one line and one button say so.
- In Swiss and Liechtenstein matters the law is read before a dispute letter or an answer about rules is written; a bare homepage or a search page is never a source; where no law could be read, the answer says so and names the provisions to check.
- Letters offer a call (except to an authority), are dated today, never address the writer, and give no amounts, dates or reasons the writer did not state. The summary has one labelled amounts line, and two deadlines no longer share one date.
- A running matter names its stage (reading documents, reading the law, checking sources, drafting, checking the answer). The chosen language is remembered, and a draft can be rewritten in another language from its row.
- The quick check reads two dates in one sentence and German ordinal dates, and its reply ends with thanks and a call offer.
- Calmer marketplace wording in all four languages.
- The page for lawyers, firms and mediators opens with a calmer first sentence in all four languages.
- Asking for a letter or email now gets the draft at once, with visible [placeholders] for missing facts and at most one question; after an analysis the first suggested reply is "Draft reply" in all four languages, and suggested replies follow the page language.
- The home page no longer shows a raw key above the advisor link, the home description names the open global marketplace again, and "Open access, verifiable trust." shows on the marketplace page (/helpers).
- "Rewrite in <language>" sits beside every draft without opening it, and the place a matter belongs to is named in the page language.
- Shared analysis only ever runs on free models: a billed model named in a setting or sent by the browser is ignored unless you use your own key.

- `/quick-letter-check` (with or without a language) now goes to the quick letter check instead of a 404.
- Added `advisor` (`Global advisor / Specialist`) to the marketplace provider kinds (`lib/professions.ts`, `lib/helpers/badges.ts`), purged all remaining user-facing "Helper" / "Helfer" / "aidant" / "aiutante" terminology across EN/DE/FR/IT, and reframed `/helpers` and `/for-lawyers` around radically democratized global access (pseudonymous specialists anywhere on earth alongside mediators, AI services, law firms, and register-checked lawyers).
- Redesigned header megamenu (`SiteNav`), 5-column footer (`SiteFooter`), homepage (`/`), and signed-in portal quick bar (`/matters`); added dedicated audience pages for clients & founders (`/for-clients`) and lawyers, law firms & mediators (`/for-lawyers`), and deepened live Solon integration (`lib/law/solon.ts`, `lib/settlement.ts`) to query Solon's 90+ authorities and cite verified official statutes inside AI settlement proposals.
- Public investor brief (`/investors`, `lib/investors.ts`) and 5-market settlement evaluation suite (`eval/settlement.ts`); signed-in personal profile hub (`/account`) with daily deadline overview, privacy shield (`ProfilePrivacyCard`, also on `/settings`), and practice status; user-facing provider directory renamed from Helpers to Lawyers, Firms & Mediators with new `firm` and `mediator` kinds (`lib/professions.ts`), cleaner `/helpers/[id]` profiles, PDF contract upload + draft `.txt` download on `/settlement`, and expanded global jurisdiction presets.
- Two-party sealed settlement rooms (`/settlement/room/[id]`, `/api/settlement/rooms/...`): Party A creates an encrypted room and shares a capability-token invite link (`#token=…`, never logged on the server) with Party B; each party submits confidentially without seeing the other's raw notes, Causius redacts personal data before generating offense, defense, and fair settlement options, and acceptance is double-blind until both parties agree on the same option.
- Two-sided AI settlement (`/settlement`, `POST /api/settlement`) and a copy-pasteable first-line settlement clause builder (`/clause`) for term sheets, founder agreements and commercial contracts. Builds full offense, full defense and non-binding fair settlement options from a contract and both parties' statements, with an invented worked startup example ready to inspect and client-side personal-data redaction before anything leaves the browser.
- Causius researches before it drafts. A turn that drafts, records a deadline or explains what a party must do, with nothing read, is sent back once to read the law or the company's own terms first; if it still has no source, the answer is labelled "unverified". A draft may cite only a provision read in the same turn, and refers only to sources that exist. A search that failed leaves a visible "search failed" step.
- Drafts state only what the person gave: an amount, reference number or past date that is not in their words or documents is refused (a [placeholder] is fine). Amounts keep their role (requested, paid, owed). Drafts follow the reader's language unless there is a stated reason.
- Letters to a company are polite and factual, with no hint of further steps, rights, a regulator or a court; Causius suggests escalation to the person in the chat instead. `draft_document` now takes `to` (company, authority or person).
- A deadline whose date has passed is shown as passed, never as the next due; the plan panel keeps passed items under a collapsed "Passed" heading.
- A draft opens in place in the Documents panel as wrapped paragraphs with Copy and Download; a letter the model puts in a code block is shown as a quotation. Overlapping drafts revise one document instead of storing two. The jurisdiction picker changes at once and says "Saving…". The matter summary is written as two or three lines. `/api/health` reports the release commit.

## 2026-12-06

- Anyone may list as a provider, with whatever credentials they have. Each credential shows one of two badges: "Checked against the register" (only once a reviewer has compared it with the public register and the signed attestation is current) or "As stated by the provider". A credential a reviewer could not confirm, or a withdrawn one, is not shown. A lawyer is labelled "checked against the register" or "as stated by the provider", never "licensed". Court representation is offered from register-checked lawyers (`/helpers?court=yes`); every other provider advises and helps, and their page points there. The listing form says which badge an entry will carry before it is added, and the review queue shows what the public sees until the decision.

- Causius says what it is: a marketplace with people in the loop and a case-management tool, for individuals and for lawyers and firms. The home page, `/platform`, the roadmap, the README and the footer say so in English, German, French and Italian, with the scope in one sentence: set up for Switzerland and Liechtenstein today; built to be jurisdiction-aware, with each matter recording its jurisdiction. What Causius itself writes is legal information, not legal advice. The home page has one button.

- The link to the source code (and to the licence beside it) is hidden on the platform page, the security page and in the footer until the forge answers reliably; nothing is shown in its place.

- A semicolon in a deadline's title is now escaped in the calendar file.

- Trust cleanup: the roadmap now shows real progress counted from `ROADMAP.md` (ticked over all items, per section and overall) instead of "0% recorded progress"; Helpers shows one calm "coming soon" line until someone is listed; the home page is three sections with one primary button (start a quick check); and the quick-check list is called "Your cases" in the header, the footer and the pages that link to it.

- Every deadline now says where it comes from, as exactly one of "From your letter" (the sentence it was read from, also marked in the letter text), "From the law" or "Set by you", with a countdown that is red only once the date has passed, and a calendar file (.ics: one all-day event, only the date and the title you see). "From the law" stays hidden until Solon can return a deadline rule with a link to its source; what Causius needs is written in `docs/solon-deadline-rules.md`.

## 2026-12-02

- A PDF can be added to the quick check, in the same box as photos. Its text is read on the server (up to 10 MB and 10 pages, never stored or logged, no model involved) and lands in the letter box, where it is anonymised like anything pasted. A PDF that is a scan says so and offers the photo picker. Messages in English, German, French and Italian.
- `pnpm eval:deadlines` measures how often the deadline is right: 21 synthetic Swiss letters (German, French, English; relative, absolute and range deadlines, five with none, including a spend-cap reset and an open-ended suspension risk) with expected dates, scored offline from stored replies in CI, or live against `/api/analyze` on the free chain with `--url`. The stored replies are fixtures, not model output. An optional private letter set (`--private <dir>`, default `/opt/causius/shared/eval-private`) is scored separately and prints only counts and metrics. Scoring reports dated-deadline precision and recall and the false-invention rate, because most letters correctly have no deadline.
- Work for yourself, whatever your permit: a workflow for someone whose residence status may limit self-employment or founding a company, and `/matters?in=CH-ZH` to start a matter already set to a place (#182).
- README, roadmap and `.env.example` brought up to date: a quick-check case can become a matter, and the host's settings are in `/opt/causius/shared/.env`.

- Causius starts with the facts, desired outcome and next step for everyday disputes, complaints and formal proceedings. See [the product direction](docs/product/dispute-resolution.md).

- Matter work now has a month calendar, a task and target-date form, and direct links back to all matters and quick cases. Source-backed legal deadlines remain separate from personal target dates.
- Add up to twenty PDF or text files from one selection; Causius uploads them one at a time and reports file errors. The existing document review can ask up to three questions across twenty documents.
- The matter now explains who may join as a legal assistant, lawyer, or AI service, and what an empty approval panel means.
- The product direction for specialist legal, medical and financial workspaces, bounded agent handoffs, and shared infrastructure is documented in `docs/product/specialist-workspaces.md`.

- Technical instructions about settings, usage, billing and other operational steps now need a source, not only statements of law.

- Every other place you write words now has the microphone too: the letter text and a matter's title when adding a case, the document-review questions, a request to a helper, a helper's headline and bio, and the reviewer's note on a credential. Each says before the first take that a voice goes to a speech service.

- In a group chat with other bots, Causius answers only the part that is law and hands a medical or other part over to the bot whose job it is, instead of answering it briefly itself (seen twice on OrangeCat's bots list, 2026-10-31).

- A Swiss non-compete is answered under Swiss law only: the answer no longer imports the German compensation rule (OR 340 to 340c need no compensation; a court may narrow an excessive clause and reduce a disproportionate penalty). Found through the OrangeCat bots list on 2026-10-31.

- A one-tap reply never decides for the reader: "Sign as written" and its kind are dropped under an answer; the chips are questions to ask next or steps to understand and negotiate.

- Shared chat scrolling now respects page and panel layouts, upward gestures and the reader's position while answers arrive (ChatKit 0.17.1).

- A matter conversation loads once when opened instead of reloading on working-status, model-choice or reply changes, preserving messages and reading position.

## 2026-10-25

- Account screens now use the shared AccountKit forms, including password recovery and reset, while retaining Causius's languages, profession labels and return routes.


What changed for the people who use Causius, newest first. Every entry comes
from a change merged into this repository; where there is a number in
brackets, it is the pull request to read for the detail.

## 2026-10-24

### Added

- **The agent finds the law by what it says.** It no longer needs to know the act
  or article. It searches Solon's copy of the law of the Confederation and of
  every place the question names, and reads the provisions that answer it. Ask
  whether something is allowed in one canton, then in another, and each
  answer rests on that canton's own text. {#law-search}

## 2026-10-23

### Added

- **The agent reads the law from Solon first.** For Swiss federal acts and
  Liechtenstein's common ones it now asks Solon, which keeps the publisher's text
  with the page it came from and a hash that proves the copy, and tells the
  answer which copy it used. Where Solon does not hold an act or an article yet,
  the agent reads the publisher itself, as before. {#law-from-solon-read}

## 2026-10-22

### Added

- **The agent reads the law itself.** For Swiss federal law it now opens the
  article on Fedlex, the official collection, and reads the text in force today
  before it states the rule. The answer cites the article with its link. This
  needs no search engine and no paid service, so it works when web search does
  not. Liechtenstein law is read the same way, from gesetze.li, the
  Government's consolidated collection, and the law of all 26 cantons through
  LexFind, from each canton's own official text. {#read-law}

- **A quick check opens as a matter.** Under the deadline, one tap moves the
  check into a sealed matter. The deadline and its sentence, the letter, the
  draft reply and the place come along. What the check hid from the model stays
  hidden. Signed out, it goes through sign-in and comes back to the check.
  {#letter-to-matter}

- **Ask across documents.** In a matter, ask up to three questions of every
  document at once: who pays, when it ends, what notice applies. The answers
  come back as a table, one row per document, and every answer quotes its
  passage. An answer whose quote is not in the document is dropped rather than
  shown. The table is saved to the matter as a draft. {#document-review}

### Fixed

- **Answers come in the reader's language.** After reading German statutes the
  agent once answered an English question in German. An answer plainly in
  another language than the reader's is now sent back to be written again,
  keeping its facts and citations. {#answer-language}

- **A turn no longer ends with "I could not finish".** Free models misbehave
  in ways that a plain answer check does not catch: one reply asked for the same
  statute a hundred and fifty times, another wrote its answer as a tool call in
  the last round, where no tool can run. A reply now runs at most eight calls
  and a repeat only once, a turn at most twelve law readings and eight searches,
  a turn with nothing to show gets one more round, with tools off, by another
  model, and the best real answer of the turn is kept when a later reply is only
  a note of a call. {#turn-never-empty}

- **Search works again, on our own server.** The search engine on the host had
  four sources, all four blocked for too many requests or a CAPTCHA, so every
  search came back empty. More free sources are switched on and a block lasts
  minutes instead of hours. The other engines still refuse the host, so search
  stays thin and the law is read from the publishers instead. No paid service
  is involved. {#search-again}

- **The agent researches before it states the law.** A real question on the
  live site was answered from memory: no search, no source, and the tool calls
  it should have made written into the answer as text. Every answer is now
  checked: one that cites law without a source, describes calls instead of
  making them, or gives a deadline without recording it, is sent back once
  (up to twice, each time to the next model in the chain); if it still fails it is shown marked
  "unverified". {#no-unsourced-law}

### Changed

- **The roadmap records where this is going.** The law will be read from Solon
  as data, with the publisher as the check; the problems people bring most
  often (a company, a divorce, a notice ending a tenancy, choosing a vehicle for
  an investment) are named as workflows to build; Luxembourg and Ireland are
  named as the next readers; and the lawyer credential is described as what it
  is, a signed selective disclosure and not yet a zero-knowledge proof. None of
  this is built. {#roadmap-direction}

## 2026-10-21

### Changed

- **A new front page.** It shows instead of telling: an invented letter
  worked through (the name hidden, the deadline found with its source, a
  draft, your decision), the days a letter usually costs against the minutes
  here, the anonymisation drawn as it happens, and an honest comparison with
  a general chatbot and a lawyer. Headlines are set in sentence case. {#front-page}
- **Italian.** The whole site, the account screens and the emails are now
  also in Italian. A letter can be translated into nineteen languages, from
  Albanian to Tigrinya. {#more-languages}
- **Switzerland and Liechtenstein.** Matters and helper profiles can be set in
  Liechtenstein as well as in any canton, and the agent is told what is
  particular to each legal order. {#markets}
- **Choose on sign-up whether you need help or give it.** Both are the same
  account. {#sign-up-role}

### Added

- **Start from a common problem.** Debt collection notice, rent increase, tax
  assessment, dismissal, insurance refused, founding an association: one tap
  tells the agent what has to be established and what to draft, and tells you
  what to have ready. No law is written into them: the agent finds and cites
  the rule and its deadline each time. "Find a helper" from such a matter opens
  the directory on its area. {#workflows}

- **Helpers you can find and ask.** A directory of legal assistants, licensed
  lawyers and AI services, with Causius AI first. Search forgives a typo;
  filter by kind, country, language and area. Nobody is invented: every
  profile is a real account that listed itself. {#helpers}
- **Become a helper.** Any account can list itself, under a name or a
  pseudonym, and still keep matters of its own. "Create a helper account" sits
  on the sign-up page. {#helper-desk}
- **A lawyer checked, and still pseudonymous.** A lawyer submits their
  admission privately; a Causius reviewer checks it in the public register.
  The public then sees a signed attestation (SD-JWT, Ed25519) that names the
  place, never the person, and anyone can check it at /verify or with the key
  at /.well-known/jwks.json. A lawyer is listed only where it was checked.
  {#attestations}
- **Ask a helper about your matter.** You choose what they see: without your
  personal details (the default) or everything. Before sending you read your
  request exactly as they will, and can hide a name the patterns missed. A
  lawyer who accepts gives you the name Causius checked, with proof it is that
  name. Ending it ends their access at once. {#engagements}

### Fixed

- **The account menu's label** no longer shows a formatting error to screen
  readers. {#account-label}

## 2026-10-14

### Changed

- **A look of its own: ink on paper.** Causius is light by default, deep
  ink-indigo on warm paper, with headlines set like an inscription; dark mode
  follows your device or the switch in the header, and your choice is kept in
  this browser. Amber and red stay for deadlines and problems only. {#look}
- **Much less to read.** The home page went from about a thousand words to
  about two hundred and forty: what it is, how it works, why it is private, who
  can help. What is real today and the identity statement moved to the
  platform page; the quick check, the case page, the helpers page and the
  security page were cut by a quarter to a third. {#less-to-read}
- **Header and footer are easier to hit.** Language, theme and footer links
  are all at least 44 by 44 pixels, and nothing runs off the edge of a phone.
  {#nav-contract}

## 2026-10-15

### Added

- **Accounts of your own.** You no longer need an OrangeCat account to use
  Causius. Register with an email address and a password, a sign-in link or a
  passkey; add two-step codes if you like. "Sign in with OrangeCat" stays as
  one button for people who have an account there, and matters you started
  that way are still yours. {#accounts}

## 2026-10-12

### Added

- **Say it, photograph it, attach it.** Starting a matter and writing in one
  use the same message box: a microphone, a camera/photos/files menu, and a
  choice of model. Photos are covered by you in the browser before they are
  read; PDFs and text files are added as they are. {#intake}
- **Speaking, disclosed.** A spoken take goes to a speech service and cannot be
  hidden first. The text comes back for you to edit, and the security page says
  so. {#voice}

### Fixed

- **Hiding personal details is sturdier.** Titles (Dr., Prof.), initials,
  ALL-CAPS names, street and PO-box forms, phone and IBAN variants are now
  caught, and a very long paste can no longer slow the check down. {#redaction}
- **The agent is stricter with what it reads.** Web pages and documents are
  treated as untrusted text, the agent refuses internal addresses, and one
  matter handles one message at a time. {#agent-hardening}
- **The security page says only what is true.** Deadline dates are readable in
  the database, detection is not perfect, and the feedback widget is named.
  {#honest-security}

## 2026-10-11

### Added

- **Matters, worked by an agent.** Sign in with your OrangeCat account and open
  a matter: Causius researches what applies and cites it, records deadlines
  and tasks, drafts documents, and proposes anything that would leave the
  matter (sending, filing, signing, paying) for you to approve. {#matters}
- **Sealed on our host.** Each matter is encrypted with its own key; the
  database alone holds no name, message, deadline or document. Your account
  name is always among the words hidden from the model. {#sealed-matters}
- **Documents in a matter.** Add a PDF or a text file; only its text is kept,
  encrypted. {#documents}
- **Domain names checked with the registries.** Before recommending a name for
  something you are founding, the agent asks the registries whether its
  domains are registered. {#domains}
- **One account across the fleet.** "Create an account" opens OrangeCat's
  screen; the same account opens OrangeCat, Solon and Loki, and the account
  menu links to them. {#sign-in}
- **The fleet's look, and the story behind it.** Causius now wears the shared
  design of OrangeCat, Loki and Solon, with new pages on how it is built, how
  it keeps matters private, and where it sits in the fleet. {#narrative}

- **Your details never reach the model.** Before a letter is sent, your
  browser replaces names, addresses, AHV and IBAN numbers, phone numbers,
  e-mail addresses, dates of birth and reference numbers with placeholders.
  You see every replacement, can add words of your own, and can preview
  exactly what is sent. The real values go back into the result on your
  device. {#anonymise}
- **Cover details on a photo.** Black out your name and address on each page
  before it is sent; what is under the box is removed from the image.
  {#anonymise-photos}
- **An anonymised case file for helpers.** Export a case with your details
  replaced, to hand to a legal assistant or a lawyer. {#anonymise-export}
- **A strict security policy.** The browser runs only scripts the page vouches
  for, sends data only to Causius, and refuses framing. {#security}

### Fixed

- **English pages answered with an error.** Every page now lives under its
  language (`/en`, `/de`, `/fr`), and `/` opens in your browser's language.
 

- **Causius speaks English, German and French.** The whole interface, and what
  an analysis says about your letter, in the language you choose in the header.
  German follows Swiss spelling. [#7] {#languages}
- **Letters of several pages.** Photograph up to four pages in order. Photos are
  made smaller in your browser before they are sent, so a phone picture is no
  longer too large. [#7] {#pages}
- **The deadline shows its source.** Under the reply date is the sentence of the
  letter it was read from, to compare with your own copy. A date the letter does
  not state is never worked out for you. [#7] {#deadline-source}
- **You are told before you start.** The intake page says whether the free
  models are on, and whether they can read photos, before you add a
  letter. [#7] {#shared-models}

## 2026-10-10

### Added

- **Causius reads a letter.** Paste an official letter or add a photo of it and
  get a case: the deadline with the days left, each thing asked of you as a
  checklist, the letter in the languages you chose, and a draft reply to fill
  in. [#7] {#intake} {#case-file}
- **Your case stays with you.** Cases are kept in your browser only. Export one
  as a file to hand to a helper or move to another device, and import it
  again. [#7] {#export}
- **Your own model.** Connect an API key from one of ten providers. The key is
  checked as you paste it, the strongest model it can use is preselected, and
  it is kept in your browser only. [#7] {#own-model}
- **Free shared models, fairly shared.** Without a key, letters are read by the
  fleet's shared free models, a few per hour per visitor. A photo goes only to
  a model that can read one. [#7] {#shared-models}
- **Helpers, and an honest line between them.** What a legal assistant may do,
  what only a licensed lawyer may do, and who may work under a pseudonym.
  Nobody is listed yet, and the page says so. [#7] {#helper-rules}
- **Roadmap and changelog.** Both are kept in the repository and shown on the
  site from the fleet map. [#7] {#records}
