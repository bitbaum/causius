import { isRegisterChecked, type CredentialKind, type HelperKind } from "../professions";

/**
 * The two things Causius says about a credential, and the one place it is
 * decided which.
 *
 * - "checked": a reviewer compared it with the public register, the signed
 *   attestation was issued and is still current. Nothing else earns it: not a
 *   submission, not a pending review, not an expired or withdrawn attestation,
 *   not a kind of credential there is no register check for.
 * - "stated": the provider says so, and Causius has not checked it.
 *
 * A credential a reviewer could not confirm, or one that was withdrawn, is
 * not shown at all (null): repeating a claim that failed a check would be
 * worse than saying nothing.
 */
export type CredentialBadge = "checked" | "stated";

export interface BadgeInput {
  kind: string;
  status: "pending" | "verified" | "rejected" | "revoked";
  /** The signed attestation, present only once a reviewer verified. */
  token?: string | null;
  expiresAt?: Date | string | null;
}

export function badgeOf(c: BadgeInput, now = new Date()): CredentialBadge | null {
  if (c.status === "rejected" || c.status === "revoked") return null;
  if (c.status === "verified") {
    const expires = c.expiresAt ? new Date(c.expiresAt) : null;
    const current = Boolean(c.token) && expires !== null && !Number.isNaN(expires.getTime()) && expires > now;
    return current && isRegisterChecked(c.kind) ? "checked" : "stated";
  }
  return "stated";
}

/** A credential as the public sees it: what it is, where, and which of the two badges. */
export interface PublicCredential {
  id: string;
  kind: CredentialKind;
  jurisdiction: string;
  badge: CredentialBadge;
}

type WithCredentials = { credentials: readonly Pick<PublicCredential, "kind" | "badge" | "jurisdiction">[] };

/**
 * May this provider be offered for representation in court? Only with a bar
 * admission checked against the register. Everyone else advises and helps,
 * and hands over to such a lawyer when someone must appear.
 */
export function mayRepresent(h: WithCredentials): boolean {
  return h.credentials.some((c) => c.kind === "bar_admission" && c.badge === "checked");
}

/** Where a provider's bar admission is checked: the places they may be offered for court work. */
export function representsIn(h: WithCredentials): string[] {
  return [...new Set(h.credentials.filter((c) => c.kind === "bar_admission" && c.badge === "checked").map((c) => c.jurisdiction))];
}

/**
 * The words for what a provider is. "Lawyer" on its own would be Causius
 * vouching for it, so a lawyer is always one of two: checked, or as stated.
 * The key is under `Professions.label`.
 */
export type KindLabel = "ai" | "advisor" | "assistant" | "mediator" | "firm" | "lawyerChecked" | "lawyerStated";

export function kindLabel(kind: HelperKind, h: WithCredentials): KindLabel {
  if (kind !== "lawyer") return kind;
  return mayRepresent(h) ? "lawyerChecked" : "lawyerStated";
}
