/**
 * Shared class strings for the app screens. Each one names a shape defined in
 * app/globals.css on the fleet tokens, so a button is one decision rather than
 * nine copies, and it is the same decision Solon made.
 */
export const btnPrimary = "btn-primary";

export const btnQuiet = "btn-secondary";

export const link = "text-link";

export const eyebrow = "kicker";

export const field = "field";

/** A summary the agent wrote as plain text with line breaks: they are kept, not collapsed into one line. */
export const summaryText = "mt-3 max-w-prose whitespace-pre-line leading-relaxed text-fg-secondary";

/** A box, used sparingly: space separates first, a frame is the last resort. */
export const card = "rounded-surface border border-border p-5 sm:p-6";

export const shell = "section-shell";

/** The shapes the account screens (components/auth) are written in, mapped onto Causius's own. */
export const button = btnPrimary;
export const buttonQuiet = btnQuiet;
export const input = field;
export const label = "block text-sm font-medium";
export const notice =
  "border border-border px-4 py-3 text-sm text-fg-secondary";
export const errorText = "text-sm text-accent";

/** A toggle in a row of choices; `aria-pressed` carries the state, so it is styled from it. */
export const chip =
  "inline-flex min-h-11 items-center rounded-control border border-border px-3 text-sm text-fg-primary transition-colors hover:border-fg-muted aria-pressed:border-accent aria-pressed:bg-accent/10";
