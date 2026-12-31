# Roadmap

See [the dispute resolution direction](docs/product/dispute-resolution.md) for consumer intake, institutional workspaces and forum governance.

Causius is a marketplace with people in the loop and a case-management tool,
for individuals and for lawyers and firms. It gives legal information, keeps
the private matter, prepares the next step and asks before sharing, and it
connects each matter to the right people: providers list the credentials they
have, and the person chooses. The marketplace is open; on 2026-12-28 nobody is
listed in it yet. Solon is the source for law and governance records.

Set up for Switzerland and Liechtenstein today; built to be jurisdiction-aware,
with each matter recording its jurisdiction.

## Now

### Read a letter and say what it wants {#read}

A letter in, a case file out: the deadline, each thing asked for, a full
translation and a draft reply.

- [x] Intake by pasted text or a photo of the letter {#intake}
- [x] The case file: deadline, checklist, translations, draft reply {#case-file}
- [x] Cases kept in the browser, with export and import {#export}
- [x] Analysis through the fleet's shared model chain, with a rate limit {#shared-models}
- [x] Your own model: connect a key, checked, strongest model preselected {#own-model}
- [x] The interface and the analysis in English, German, French and Italian; letters translated into nineteen languages {#languages}
- [x] Letters of several pages, photographed in order {#pages}
- [x] The deadline shown with the sentence of the letter it was read from {#deadline-source}
- [x] Shared model keys set on the host, and the first real letter analysed there
- [x] A set of synthetic letters with known deadlines, scored offline in CI, and a live run on request {#deadline-eval}
- [ ] Real letters, given with consent, added to that set
- [x] Letters that arrive as a PDF: read on the server for their text, a scan sent back to photos {#pdf-intake}

### Private by construction {#privacy}

The model reads what a letter asks for; it does not need to know who it is
about. Nobody — the model provider, a helper, Causius — sees more than they
need.

- [x] Personal details replaced in the browser before a letter is sent {#anonymise}
- [x] Details covered on page photos before they are sent {#anonymise-photos}
- [x] An anonymised case file to hand to a helper {#anonymise-export}
- [x] A strict content security policy and security headers {#security}
- [ ] Read the text of a photographed page in the browser, so photos are anonymised automatically too
- [x] The invite to a settlement room works once: opening it gives the other side a key the sender never sees {#settlement-invite}
- [x] One list of where each feature stands under Swiss law, checked in CI, with the gap shown on every page that is not yet compliant {#compliance-status}
- [ ] A licensed Swiss lawyer (and one from Liechtenstein) confirms that list
- [ ] A delete button and an end date for settlement rooms
- [ ] A privacy policy, terms and an imprint, with the operator's legal name and address
- [ ] Model providers that contractually do not train on or retain what they are sent
- [ ] An independent security review before the first real users

### Say what Causius is, in one place {#identity}

Problem, solution, mission and vision live in the Loki project profile and are
rendered here, never written twice.

- [x] Roadmap and changelog kept in this repository and rendered from the fleet map {#records}
- [ ] Problem, solution, mission and vision filled in on the Loki profile
- [ ] An OrangeCat profile, so the project can be found and funded
- [ ] A Solon organisation, so its rules can be decided in the open

### Matters worked by an agent {#matters}

A matter is anything legal to be handled. The agent researches, records
deadlines, drafts, and proposes anything outward for the owner to approve.

- [x] Causius accounts of its own (password, sign-in link, passkey, two-step codes); Sign in with OrangeCat as one way in {#sign-in}
- [x] Matters stored on our host, each sealed with its own key (AES-256-GCM) {#sealed-matters}
- [x] The agent: web research with sources, deadlines, tasks, facts, drafts, approvals {#agent}
- [x] Every personal detail, and the account name, hidden from the model {#agent-privacy}
- [x] Documents added to a matter: PDF and text, only the text kept {#documents}
- [x] Check domain names with the registries before founding on a name {#domains}
- [x] Start from a common problem: a workflow says what to establish and draft, never the law itself {#workflows}
- [x] Ask up to three questions across every document of a matter, answered as a table with the passage each answer came from {#document-review}
- [x] The agent reads the law itself from the official sources, for no fee: Swiss federal law from Fedlex, Liechtenstein from gesetze.li and all 26 cantons through LexFind {#reads-law}
- [x] Every answer checked before it is shown: law needs a source, a deadline given is a deadline recorded, tool calls are made and not narrated, the answer is in the reader's language, and a turn always ends with an answer {#answer-checks}
- [ ] Watch a matter's rules: tell its owner when a law, a form or a deadline it depends on changes
- [ ] Deadline reminders by e-mail
- [x] Bring a quick-check letter into a matter in one step {#letter-to-matter}
- [ ] Keys only the owner holds, so the operator cannot open a matter
- [x] A matter calendar with source-backed legal deadlines kept distinct from the person's own target dates
- [ ] People and services described by what they can do, beside the credentials they list
- [x] A visible route from a matter back to all matters and quick cases
- [ ] Bounded, permissioned work handoffs to other services, with the request and result kept in the matter
- [ ] The shared-workspace direction and package boundary are described in [Specialist assistants belong inside a workspace](https://github.com/bitbaum/causius/blob/main/docs/product/specialist-workspaces.md)

The intended product direction is a specialist interface for each domain over
shared workspace infrastructure. The current matter engine is domain-neutral
and becomes a package when a second specialist product adopts it; Causius stays
responsible for legal rules and safety. Cross-agent dispatch through Loki is
not implemented yet.

### Run by one person {#back-office}

- [x] A back office for the owner: counts, revenue against AI cost per customer, sales, partners, posts and compliance {#back-office-screens}
- [x] A model call that costs money is paid out of the customer's own payments, at most 30% after fees and VAT {#money-rule}
- [ ] A subscription people can buy; its payments fill the money screens

### The fleet's design and a technical narrative {#site}

- [x] Built on @bitbaum/design-tokens, in the grammar Solon and Loki use {#design}
- [x] Platform, Security and Ecosystem pages; the fleet read from the fleet map {#narrative}

## Next

### The law from Solon {#law-from-solon}

Causius holds legal work; the law itself belongs in Solon, as data. Until it is
there Causius reads the official publishers directly, and keeps doing so as a
check. The plan, the sources and the sizes are in Solon's
`docs/design/2026-10-law-as-data.md`.

- [ ] Solon holds the acts (its register, then federal text, then Liechtenstein, then the cantons)
- [x] The agent asks Solon first and falls back to the publisher; an answer cites the publisher's link and Solon's hash. Done for federal acts and Liechtenstein's ten common acts; cantonal acts are still read from LexFind {#law-from-solon-read}
- [x] The agent finds the law by what it says: it searches Solon's text of the Confederation and of the places a question names, then reads the provisions that matter, so "may one keep a fox in Graubünden, and in Lucerne?" is answered from both cantons' own text {#law-search}
- [ ] The agent asks Solon for cantonal acts too, once Solon names them by abbreviation or reads each canton's own text {#law-from-solon-cantons}
- [ ] The agent tells a person when a law a matter depends on has changed, with what changed

### The big problems, as workflows {#big-workflows}

A workflow says what to establish and what to draft, never the law itself. The
common problems are covered (debt, rent increase, tax assessment, dismissal,
insurance refusal, association). The ones people most often bring, and that
Causius can only meet today by improvising, are not:

- [ ] Founding a company in Switzerland or Liechtenstein: the form (GmbH, AG, sole proprietorship), capital, statutes and the founding checklist; the notarial deed, the capital deposit and the register entry are handed over to a notary, never done here {#wf-company}
- [ ] Divorce: agreement or dispute, children, property and pensions; the petition and a draft convention; a lawyer recommended where the law and the sums call for one {#wf-divorce}
- [ ] A notice ending a tenancy, and an eviction: which it is, the thirty days to contest, the request for an extension, the draft {#wf-termination}
- [ ] Choosing a vehicle for an investment or an inheritance (foundation, Anstalt, company, fund) and comparing it across Switzerland, Liechtenstein, Luxembourg and Ireland: a sourced first draft, and then a licensed trustee or lawyer {#wf-vehicle}

### Law beyond Switzerland and Liechtenstein {#more-law}

Switzerland and Liechtenstein are the markets. A country is added by giving it
a reader for its official publisher; Luxembourg and Ireland are first, because
vehicle comparisons need them.

- [ ] Luxembourg: Legilux, read as Fedlex is
- [ ] Ireland: the Irish Statute Book, read the same way
- [ ] The citation check recognises each market's way of citing law, so a rule quoted without a source is caught there too (today it knows Swiss and Liechtenstein forms only)

### A marketplace with people in the loop {#helpers}

Anyone with something to offer lists themselves, with whatever credentials they
have, and will be paid on OrangeCat. Causius adds one honest badge per credential,
and the person chooses.

- [x] The rules: two badges, who may be pseudonymous, and court representation for lawyers in the register {#helper-rules}
- [x] Providers list themselves by jurisdiction, area and language, under a name or a pseudonym {#directory}
- [x] Anyone may list, with any credentials: each one shows "Checked against the register" or "As stated by the provider" {#credential-badges}
- [x] Court representation offered from lawyers checked against the register; every other provider advises and helps, and points there {#court-routing}
- [ ] More credentials a reviewer can check against a public register (notaries, mediators, tax advisers)
- [ ] A provider's own words for a credential, shown beside its badge
- [x] A lawyer's identity held privately and shown to a client when they engage them {#disclosure}
- [x] A lawyer's admission checked against the public register before the label, published as a signed attestation {#attestation}
- [x] Ask a helper about a matter, sharing it with or without your personal details {#engage}
- [ ] Helpers paid through OrangeCat, with the money held until the work is accepted; a flat price per piece of work, never a share of a lawyer's fee
- [ ] Credentials issued by a bar itself, so the check needs no word of ours. Today's attestation is a signed selective disclosure: a reviewer checked the admission, and the public sees only what the lawyer chooses. It is not yet a zero-knowledge proof, and says so
- [ ] Notices by e-mail when a helper is asked, answers or writes

### Case management for lawyers and firms {#firms}

The matter engine individuals use, as the daily tool of a practice.

- [x] One sealed record per matter: conversation, facts, deadlines, tasks, documents, approvals {#matter-record}
- [x] Each matter records its jurisdiction {#matter-jurisdiction}
- [ ] A firm's workspace: several people on the same matters, with roles
- [ ] Matters grouped by client, with a view across all open deadlines
- [ ] Hand a matter from a provider to a register-checked lawyer in one step, with what was shared kept as it was

### Decide the marketplace rules in the open {#governance}

Who is admitted, what a label requires and how a dispute is settled are
decisions, and decisions belong on Solon.

- [ ] Admission and labelling rules adopted by a recorded vote
- [ ] A dispute between a person and a helper has a written path

## Later

### A matter shared with a helper {#rooms}

- [x] A shared matter: the person, their helper and the agent in one thread, the helper seeing only what is shared {#shared-matter}

### Legal existence {#existence}

- [ ] Found a company or an association: documents prepared by the agent, filed on approval
- [ ] Register a domain on approval, through a registrar connected to OrangeCat payments
- [ ] Contracts signed by the parties, obligations tracked, payment held in escrow on OrangeCat
- [ ] Law firms running Causius on models inside their own walls

### More than letters {#beyond}

- [ ] Forms filled from the facts already in the case
- [ ] Guides per jurisdiction for the most common procedures
