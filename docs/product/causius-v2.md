# Causius v2: the dispute room (product plan, draft, 23 Dec 2026)

Status: DRAFT by Dev Causius, from G's direction of 23 Dec 2026. It replaces the 21 Dec shared-case-space draft (/workspace/causius-drive/prd/shared-case-space.md) as the plan; that draft's items are folded in below. The Causius · legal review of 21 Dec (shared-case-space.legal.md) is **binding** and is merged here. Causius · legal has not yet reviewed this v2. A licensed Swiss lawyer (and an LI lawyer for LI cases) must review it before any real user. Publishing anywhere public needs G's OK; until then it stays in docs/product only and off ROADMAP.md and /roadmap.
Standing limits: the police-contact and rights-card screens stay off and CAUSIUS_POLICE_CONTACT stays unset. Solon is the single channel to authorities and the source for law and deadline rules. CH and LI first. AI spend stays within CHF 10/month; free providers by default.

## 1. First principles: what a dispute needs

Courts, arbitration, mediation, conciliation, prosecutors, judges and lawyers are all means to one end: **settling a disagreement between people so that both can move on**. Strip the institutions away and a dispute needs six things:

1. **A clear account of what happened**, with evidence, and of what outcome each side wants.
2. **Understanding**: what the rules are, what the options are, what the risks and deadlines are, in plain words.
3. **Help from people who know more**, chosen freely, whose qualifications are visible.
4. **Communication**: with one's own helpers, with the other side, and with whoever decides.
5. **A way to decide**: agreement between the parties, a neutral third party who mediates, or a third party both sides accept as deciding (a court, an arbitrator, a private forum).
6. **A record** both sides can trust: what was said, agreed, decided, and by when.

Where it breaks today:
- **The client is outside the room.** The client talks to their lawyer by email; the lawyer talks to courts, authorities and the other side by email and phone. The client often cannot see what is being said for them.
- **No agreed level of autonomy.** Some lawyers pre-clear every step, some copy the client in, some act alone. Each can be right for some client (a very busy client may want to delegate everything), but today the client rarely gets to choose.
- **Two separate AIs.** Client and lawyer each use AI on their own, and neither sees what the other's AI produced.
- **Help is hard to find and compare.** Who is qualified, who is admitted where, and who can represent in court is often unclear.
- **Disputes are pushed toward formal proceedings** even when a direct talk, mediation or a private forum would settle them faster and cheaper.

What Causius adds: **one room** where the client, the AI and whoever the client invites work on the same facts, and where the client chooses how much is done with or without them.

## 2. The product in one paragraph

Causius is a dispute room. By default it holds the client and the AI: the client describes the problem, and the AI explains, researches with sources, tracks deadlines (marked proposed until a person confirms), drafts, and proposes one next step. At any moment the client can call on the AI, and can invite an attorney, a law firm, or any legal advisor from the open global marketplace. Every advisor shows what they are: their credential level, with "Checked against the register" or "As stated by the provider", and whether they can represent in court. The client and the invited advisor work in the same thread, see the same facts, and the client chooses how the advisor acts: **pre-clear**, **keep me copied**, or **act for me**. Nothing leaves the room without a person's approval. When a dispute needs a neutral, Causius opens a separate confidential room for direct settlement, mediation or a private forum, where both sides can take part. People can use Causius under a pseudonym, and advisors can be pseudonymous while their credentials are checked. Public message: choice, transparency and access.

## 3. Roles

| Role | Who | Can | Credential shown |
|---|---|---|---|
| **Client** | The person with the dispute; owns the room they opened | Write, ask the AI, invite, remove anyone they invited, choose the autonomy level, approve outward steps when there is no counsel, export and delete their side | none |
| **AI** | The Causius assistant (whichever model answers; free providers by default) | Summarise, explain, research with sources, draft, propose deadlines and next steps. Never sends anything. Labelled AI-generated, not legal advice; says who it speaks for; does not take sides between client and advisor | "AI service" |
| **Advisor** | Any legal advisor, who need not be a lawyer | Read and write in the shared thread, draft, propose deadlines, keep advisor-only notes | "As stated by the provider", or "Checked against the register" for a checked credential; labelled **cannot represent in court** unless register-checked as admitted |
| **Counsel** | A lawyer whose bar admission is checked against the register, or a member of a firm acting on the mandate | Everything an advisor can, plus confirming deadlines, setting the visibility level within the rules in section 4, approving outward steps | "Checked against the register" (which register, when) |
| **Firm** | A law firm; several of its people on one room | As counsel, per member | As counsel |
| **Mediator** | A neutral invited by both sides | Works **only** in the separate mediation room | Checked where a register exists, else stated |
| **Arbitrator or private forum** | A neutral or institution both sides agreed to | Works only in the separate forum room, under the forum's documented rules | Sourced facts only; never named judges |

Legal rules kept: there is **no counterparty role in the client–advisor room**. A counterparty meets the client only in a settlement, mediation or forum room. An advisor who is not counsel on the mandate is an outside third party, so their access needs the client's informed consent, recorded. Each side keeps its own file: removing one side never deletes the other side's copy. Separate the *room owner* from the *case controller*: either the client or counsel may open a room.

## 4. The attorney-autonomy setting (the client's choice)

Set per room by the **client**, shown to everyone in the room, changeable by the client at any time; every change is logged.

| Level | What the advisor does | What the client sees |
|---|---|---|
| **Pre-clear** | Shares each draft for an outside step with the client before it goes out | Every draft awaiting approval, then what was sent |
| **Keep me copied** (default) | Acts, and records each outside contact in the room as it happens | The timeline, at the visibility level below |
| **Act for me** | Acts alone and records outside contacts when convenient, at least at milestones | The timeline, at the visibility level below; the client can always ask for more |

Merged with the legal review (binding):
- Autonomy controls **when the advisor asks the client before acting**. It never lowers what the client may see. Even in "act for me", the client stays the principal and can ask for an account at any time (OR 400(1), as cited in the legal review).
- The visibility of the timeline defaults to **summaries only**. Counsel may raise it to **full**. Lowering it to **milestones only**, or hiding one entry, needs a short reason the client can see, and is logged. The client can ask for more detail on any entry; the request is logged and shown to counsel.
- Advisor-only notes, drafts and strategy never appear to the client at any level.
- Forwarded email is accepted only from a member's verified address, and stays hidden from the client until counsel confirms it.
- If counsel leaves or is removed, the client keeps what was visible to them, and the level cannot be lowered afterwards.
- Every deadline is marked **proposed** or **confirmed**, with its source sentence and rule. Unconfirmed deadlines say "not confirmed, check with your lawyer" and never say the client is safe.
- With no advisor in the room, the client decides alone; outward steps still show that no lawyer checked them.

## 5. Pseudonymity (as Diplodoctor does it)

What Diplodoctor has today (read from bitbaum/diplodoctor, origin/main):
- Accounts are optional and **pseudonymous by default**: the display name is chosen by the person, may be empty, and need not be real. A sign-in without email gets a reserved `.invalid` address.
- A person can work under a name or a pseudonym; labels distinguish an AI model, an assistant's opinion, and a licensed professional.
- A licence is verified privately, and a **zero-knowledge proof** of a licence, so a licensed professional can stay pseudonymous, is planned and must not be claimed before it exists.

Causius already matches most of this: anyone may be pseudonymous (AGENTS.md), participants carry an alias per matter, a provider lists under a name or pseudonym, and a register-checked lawyer's verified legal name is disclosed only to a client who engages them.

Plan for v2:
- **Pseudonymous client**: a room needs no real name. Invited advisors see the alias unless the client chooses to show more (the existing "full" / "anonymised" sharing choice).
- **Pseudonymous advisor**: allowed; the credential badge is what the client relies on. Court representation only from register-checked lawyers; their name is disclosed to the client on engagement, as today.
- **Heteronymity** (one person keeping several separate identities, for example different pseudonyms for different disputes): **not found in the Diplodoctor repo**. Treat it as an open question for the Diplodoctor team (section 12). Candidate design: per-room aliases, with no link between a person's rooms visible to other members.

## 6. Money flow

Today: no payments. The roadmap says helpers are paid through OrangeCat, with the money held until the work is accepted, at a flat price per piece of work, and never a share of a lawyer's fee; the marketplace page says "Causius never takes a cut". Any paid referral arrangement must be disclosed (legal review).

Options:
- **A. Off-platform.** Advisor and client settle payment between themselves; Causius records the agreed price only. No new cost or compliance. Weakest experience.
- **B. OrangeCat payment, direct.** The client pays the advisor through OrangeCat for a fixed piece of work. Matches the roadmap.
- **C. OrangeCat escrow.** As B, with the money held until the client accepts the work. Best for trust; needs escrow and dispute rules.
- **D. Causius fee or subscription.** A platform fee, or paid plans for firms. Conflicts with "never takes a cut" unless G decides otherwise.

Open questions for the CFO: which option first; who is merchant of record; currencies (CHF, EUR, and others for global advisors); VAT and invoicing; whether lawyer fee rules in CH/LI restrict how a lawyer may be paid through a platform; refunds and disputes over payment; whether any fee is planned, and how it is disclosed.

## 7. Private forums and settling directly

Order of steps offered in a room, from lightest to heaviest: **direct talk or written request → settlement proposal → mediation → private arbitration or forum → state proceedings** (always available; some disputes must go there).
- **Settlement**: reuse the two-party sealed settlement rooms (`lib/settlement-rooms.ts`, `/settlement/room`), where each side's private submission stays private and acceptance is double-blind.
- **Mediation**: its own confidential room with only the mediation participants, apart from the case timeline (ZPO 216).
- **Private arbitration or forum**: start by working with an existing provider (dispute-resolution.md); document the agreement to the forum, its rules, appointment and conflict checks. Causius does not run its own forum until a partner pilot shows what it needs.
- **Forum directory**: Zürich and federal first, then Zug, then LI, then Swiss conciliation and ombudsman bodies; other forums (including DIFC, AIFC, arbitral institutions) later as sourced directory entries only, each fact with a source link and "checked on" date, never named judges, no ratings.
- Check EU AI Act scope for AI used in mediation or arbitration support (legal review, unverified date).

## 8. What exists, what is reused, what changes

Reused as is:
- Sealed matters (AES-256-GCM per matter, key sealed with the master key), the append-only `events` thread, documents, items (deadlines, tasks), approvals for anything outward.
- **Shared matters**: `participants` with roles owner / helper / observer, a per-matter alias, and `sees` full / anonymised; engagements where the owner asks a helper and can end it at any time.
- The matter agent: research with sources, law from Solon first, deadlines, drafts, approvals; personal details hidden from the model.
- Accounts (password, link, passkey, two-step codes) and Sign in with OrangeCat; same auth in every app.
- Marketplace: kinds ai, advisor, assistant, mediator, lawyer, firm; badges "Checked against the register" / "As stated by the provider"; signed attestations.
- Two-party settlement rooms; the letter check and case file; four languages.

Redesigned:
- The matter page becomes the **room**: who is in it, the thread, one next step, one obvious next button ("Ask Causius", or "Invite an advisor").
- Engagements become **invites** into the room, bound to the invited account.
- The marketplace becomes the place to pick someone **to invite into a room**.

Cut or kept off:
- No ratings, reviews or scores of people or institutions.
- No police-contact or rights-card screens (stay off).
- No counterparty in the client–advisor room.

## 9. Ranked build items

Weight: S under one session, M one or two sessions, L three or more or needs outside input. Done = live on causius.orangecat.ch. Routing: each item is one Loki Claude Code session (Sonnet while weekly usage is high), one PR into next.

| # | Item | Weight | Done / left | Why |
|---|---|---|---|---|
| 1 | **Slice 1: the room, client + AI, invite one advisor** | M | Left. Parts exist (matters, shared matters, engagements, badges) | Smallest end-to-end usable slice of the v2 vision |
| 2 | Autonomy setting and visibility rules | M | Left | The client's choice; legal visibility rules |
| 3 | Private threads and AI context limits | M | Left | Legal must-have 2 and 3 |
| 4 | Timeline of outside contacts, incl. forwarded email quarantine | M | Left | Fixes "no idea what is going on" |
| 5 | Deadlines proposed / confirmed, shared next step | S–M | Partly: deadlines with source sentence exist | Legal must-have 7 |
| 6 | Outward approval with the autonomy level applied; authority steps via Solon | S | Partly: approvals exist | Human in the loop |
| 7 | Pseudonymous and per-room aliases, disclosure on engagement in the room | S–M | Partly: aliases and disclosure exist | Privacy, global advisors |
| 8 | Audit log view, per-side export and deletion | M | Left | Legal must-have 8 |
| 9 | Settlement and mediation rooms linked from a room | L | Partly: settlement rooms exist | Paths to a solution |
| 10 | Paying advisors via OrangeCat | L | Left; needs CFO answers | Financial side |
| 11 | Forum directory and private forum pilot | L | Left; needs partner and legal | Beyond state forums |
| 12 | Launch gate: provider auxiliary contracts, DPIA, security review, licensed lawyer sign-off, G's OK | L | Left; outside input | Before any real user in a shared room |

**1. Slice 1 (M).** A signed-in client opens a matter and sees it as a room: "You and Causius", the thread with the AI, and one next button, **Invite an advisor**. From the marketplace or by email, the client invites one advisor or lawyer; the invite is bound to that account. Before accepting, the invitee sees what they will be able to read. On accepting, the advisor joins the same thread; their credential level and badge show beside their alias. The client can remove them, which takes effect at once. Behind `CAUSIUS_CASE_SPACE`, unset.
- Accept: client creates a room, asks the AI, invites an advisor, advisor accepts and writes in the thread, client sees the reply and the advisor's badge, client removes the advisor, the advisor then gets 404; a stranger gets 404; a forwarded invite opened by another account is refused; invite, accept and removal are logged; the matter stays sealed, and member access uses key wrapping, never a plaintext key; advisor access records the client's consent; with the flag off nothing changes.
- Adapts the 21 Dec item 1 brief (members and roles): same base, plus the room view, the AI in the thread, the badge, and an end-to-end walk.

**2. Autonomy and visibility (M).** The three levels in section 4, chosen by the client; visibility levels with the legal mechanics.
- Accept: each level and visibility combination shows exactly the allowed fields (tested); lowering or hiding needs a reason shown to the client and is logged; advisor-only notes never reach the client; both sides see the current settings.

**3. Private threads and AI limits (M).** Client-only and advisor-only threads, enforced server-side; the AI reads only what every reader of the thread it is called in may see.
- Accept: a private thread is invisible to other roles; an AI answer in the shared thread never draws on a private thread (tested); AI messages are labelled AI-generated, not legal advice.

**4. Timeline of outside contacts (M).** One-line entries: date, who, kind, summary, document. Forwarding only from verified member addresses, quarantined until counsel confirms.
- Accept: entries store who logged them and keep earlier versions on edit; quarantined entries are hidden from the client; police-contact entries follow the off rule.

**5. Deadlines (S–M).** Proposed / confirmed status, source sentence, rule.
- Accept: unconfirmed deadlines are visibly "not confirmed"; reminders for confirmed deadlines, delivery logged.

**6. Outward approval (S).** Approval record names person, role, time and exact text; in "pre-clear" the client approves before counsel sends.
- Accept: no send path without an approval record (tested); authority steps go through Solon only.

**7. Pseudonymity (S–M).** Per-room alias; client picks what an invited advisor sees.
- Accept: another member never sees a link between a person's rooms; a checked lawyer's name reaches only the engaging client.

**8. Audit and per-side export (M).** Accept: each side sees log entries only about content it may read; deleting one side keeps the other side's file.

**9. Settlement and mediation rooms (L).** Accept: mediation content never appears in the case timeline; Causius · legal checks before users see it.

**10. Payments (L).** Accept: CFO answers recorded; no paid placement that looks like a ranking; referral income disclosed.

**11. Forums (L).** Accept: sourced facts only, correction route, no named judges; partner pilot first.

**12. Launch gate (L).** Accept: all legal must-haves met; DPIA (DSG Art. 22); licensed Swiss lawyer sign-off; G's OK to show the flag.

## 10. Deployability

Every slice ships behind `CAUSIUS_CASE_SPACE`, unset on prod, and is walked with the flag on in a preview or test setting with synthetic accounts. Nothing in a shared room is shown to real users before item 12. Existing pages keep working with the flag off.

## 11. Public framing

If G approves publishing: choice, transparency and access; "Open global marketplace" stays. No attacks on attorneys, courts or institutions. G's private framing stays internal. Never G's own case, client data or other people's details.

## 12. Open questions

**Causius · legal**
1. Review this v2. Does the client-chosen autonomy setting fit the mandate rules, given visibility stays governed by your 21 Dec mechanics?
2. Which advisors who are not lawyers may give paid advice in CH cantons and LI? (Marked unverified in your review.) How should the label "cannot represent in court" be worded?
3. Can a pseudonymous advisor be engaged, and what must be disclosed to the client, and when?
4. Does the 21 Dec rule "counsel sets the visibility level" change when the client opened the room and invited counsel?

**CFO**: the questions in section 6.

**Skif**: what should a dispute room hand to or take from Skif when a dispute also involves personal safety, without turning on the police-contact screens? Which evidence-keeping ideas from Skif belong in the room's record?

**Diplodoctor**
1. How is heteronymity handled in Diplodoctor? It is not in the repo; is it planned elsewhere?
2. Can per-room aliases and private credential checks be shared as one pattern across both products?
3. Status of the zero-knowledge licence proof.
