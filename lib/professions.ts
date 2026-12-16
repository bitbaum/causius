import { TRANSLATION_LANGUAGES } from "./languages";

/**
 * Who may help, and what each kind may do. The one place this is decided.
 *
 * Causius's matter and helper engine knows nothing about law; this file is the
 * domain. Diplodoctor runs the same shape with `doctor` where this says
 * `lawyer`: change the kinds here and the credential they need, not the store.
 *
 * ANYONE MAY LIST, WITH WHATEVER CREDENTIALS THEY HAVE (product decision,
 * 2026-12-06). What a person is told about each credential is one of two
 * things, decided in lib/helpers/badges.ts and nowhere else: "Checked against
 * the register" (a reviewer compared it with the public register and the
 * signed attestation is current) or "As stated by the provider". The kind a
 * provider picks is their own description, never a statement by Causius.
 *
 * One line is not ours to move: representing someone in court is for lawyers
 * entered in the register. So court representation is offered only by a
 * provider whose bar admission is checked (`mayRepresent`).
 */
export const HELPER_KINDS = ["ai", "advisor", "assistant", "mediator", "lawyer", "firm"] as const;
export type HelperKind = (typeof HELPER_KINDS)[number];

/**
 * What a provider may list. A closed list, like areas and languages, so a
 * credential reads the same on every profile and no label Causius shows is a
 * provider's own wording; the detail belongs in their profile text.
 */
export const CREDENTIAL_KINDS = [
  "bar_admission",
  "law_degree",
  "notary",
  "mediator",
  "paralegal",
  "tax_adviser",
  "patent_attorney",
  "experience",
  "other",
] as const;
export type CredentialKind = (typeof CREDENTIAL_KINDS)[number];

/**
 * The kinds a reviewer can compare with a public register today. Only these
 * enter the review queue and only these can ever be shown as checked.
 */
export const REGISTER_CHECKED_KINDS: readonly CredentialKind[] = ["bar_admission"];
export const isRegisterChecked = (kind: string): boolean => (REGISTER_CHECKED_KINDS as readonly string[]).includes(kind);

export interface Profession {
  /** A person operates it rather than being it: an AI service answers through its operator. */
  operated: boolean;
}

export const PROFESSIONS: Record<HelperKind, Profession> = {
  ai: { operated: true },
  advisor: { operated: false },
  assistant: { operated: false },
  mediator: { operated: false },
  lawyer: { operated: false },
  firm: { operated: true },
};

/** Languages a helper may list: the ones a letter can be translated into. A closed list, so a filter means something. */
export const HELPER_LANGUAGES = TRANSLATION_LANGUAGES;

/** Areas of law a helper may list. Closed for the same reason; "other" is the escape. */
export const HELPER_AREAS = [
  "tenancy",
  "employment",
  "migration",
  "family",
  "debt",
  "social",
  "tax",
  "company",
  "contracts",
  "criminal",
  "administrative",
  "other",
] as const;
export type HelperArea = (typeof HELPER_AREAS)[number];
