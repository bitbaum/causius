# Specialist assistants belong inside a workspace
See [Help people resolve disputes](dispute-resolution.md) for Causius’s product direction.

People do not come to an AI with a blank prompt. They come with a situation,
documents, dates, decisions to make, and work that must get done. A useful
assistant therefore needs more than a conversation: it needs an interface for
the work, and a clear way to bring in the right person or service when the work
crosses a boundary.

That is the direction for Causius and the wider product family: a specialist
interface for legal work, another for health, another for financial planning,
and a shared, privacy-conscious workspace underneath them. The interfaces
should feel native to their domain. The common work should not be rebuilt in
each one.

## The workspace is the product

A workspace holds the context that makes an assistant useful over time:

- **Documents and evidence.** Bring in a group of files, see what was accepted,
  ask the same bounded questions across them, and keep each answer beside the
  passage that supports it.
- **A calendar and task list.** Show source-backed legal deadlines separately
  from dates the person chooses for their own planning. If no legal deadline
  can be established, say so and let the person set a target date.
- **Decisions and approvals.** Make it clear when nothing needs the person's
  attention. When an action would leave the workspace, show what will happen,
  what information will be shared, and who will receive it before asking for a
  decision.
- **People and services.** Explain who is already involved and what each can
  do. A legal assistant can help with process and paperwork; only an admitted
  lawyer gives legal advice or representation where the law requires one. An
  AI service should be identified as a service, with its operator and scope
  clear.
- **A route through the work.** Keep the way back to the person's other matters
  and cases visible. Empty states should offer the next useful action or explain
  why no action is needed.

For a legal matter, a deadline is not just a date. It needs the source text, the
rule used to compute it, and any assumption about when a notice arrived. A
person's own target date is useful too, but it must not look like a legal
deadline. That distinction is a small interface choice with a large effect on
trust.

## Specialist interfaces, shared foundations

Causius owns legal research, legal workflows, jurisdiction, citations, and the
boundary between legal information and legal advice. A health assistant must
own its clinical scope, evidence standards, privacy rules, and escalation
thresholds. A financial assistant must own its regulatory limits, suitability
questions, and conflict disclosures. A shared package should never turn those
different responsibilities into one generic prompt or one shared policy.

The reusable layer is the work infrastructure: encrypted workspaces, document
intake and extraction, source references, calendar items, participants,
permissioned handoffs, and an audit trail. Causius already has a domain-neutral
matter engine; the repository says to extract it when a second domain adopts
it. That is the right trigger for a package: prove the boundary in a second
specialist product, then make the shared contract explicit and release it for
both products.

## Connected agents with bounded handoffs

Causius should be able to ask another suitable service for a bounded piece of
work—for example, to translate a document, calculate a figure, or inspect a
set of records—then bring the result back into the same workspace with its
source and status intact. The person should not have to copy and paste their
case between unrelated bots.

The product family gives that direction a natural shape. OrangeCat is the
place to discover and identify services and their operators. Loki is the
engineering plane; the proposed connection is to use it to coordinate delegated
agent work. Solon remains the source for legal rules and governance. Causius
remains responsible for deciding whether a returned result is relevant to the
legal matter and for showing its evidence. These connections are a product
direction; the current Causius matter flow does not yet dispatch a task to
another agent through Loki.

A handoff should carry only the information needed for the selected task. It
should state the requested output, recipient, access scope, and whether the
recipient can retain or reuse the material. The original workspace should keep
the request, approval, recipient, status, and returned result. A service must
not silently inherit the entire matter because it was convenient to call.

## Document dumps should become an orderly intake

People should be able to select a batch of documents, see upload progress and
which file failed, and then ask a small set of questions across the batch.
Answers should stay attached to their source documents and exact
passages. Scans should be identified as scans, with OCR offered as a distinct
step whose privacy and cost are explained.

Causius currently accepts PDFs and text files, keeps extracted text rather
than the original upload, and can review up to twenty documents with up to
three questions per document. The matter screen is being improved to accept a
batch of up to twenty files in one selection. This is a useful first version
for ordinary legal records; it does not yet provide general OCR, a reusable
cross-domain ingestion package, or a service-to-service handoff.

## A practical sequence

1. Make the matter screen navigable and its empty states useful; let a person
   add a task and a target date without presenting that date as legal advice.
2. Make a twenty-file intake and review path understandable, including
   per-file progress and clear partial-failure handling.
3. Define a handoff contract with explicit recipient, data scope, approval,
   status, result, and provenance; prototype one low-risk service task.
4. Confirm the same workspace and document needs in a second specialist
   product. Extract only the proven domain-neutral code into a shared package.
5. Keep medical and financial interfaces separately accountable for their own
   safeguards, while using the shared work layer where it fits.

The measure of progress is not how many bots are connected. It is whether a
person can bring a real situation into one place, see what is known and what
remains uncertain, get the right help without losing control of their
information, and leave with clear next steps.

## The visual bar

Beauty is part of usability: it can make a complicated workspace feel
considered, reduce visual noise, and help important information hold its place.
The reference image's useful qualities are its strong light-dark contrast,
confident typography, precise data alignment, and restrained, expressive art.
It is an aesthetic reference, not an instruction to use that image or copy its
subject.

The current paper-and-ink character already fits Causius well. Keep it as the
starting point and use the reference to judge composition, hierarchy, contrast,
and detail—not as a reason to replace the visual system. Any refinement belongs
in the existing design tokens and semantic component classes. A calendar or
evidence list should read cleanly at a glance; warning colours should keep
their meaning; keyboard focus and clear labels remain part of the design.
