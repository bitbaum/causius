import { defineBrand } from "@bitbaum/design-tokens/brand";

/** Where Causius is served. The issuer of every attestation, whatever origin a dev server runs on. */
export const CANONICAL_URL = "https://causius.orangecat.ch";

/**
 * Who this deployment is, for accounts (cookie prefix, authenticator and passkey
 * names) and for a reader's own model (the referer it names).
 *
 * Accounts pin their origin rather than reading it from the request (behind
 * Caddy the app sees its internal one), so a local `pnpm dev` on localhost
 * would refuse every sign-in. `CAUSIUS_DEV_URL` names the local origin, and is
 * honoured only outside production: on the box it cannot move the origin.
 */
const siteUrl =
  process.env.NEXT_PUBLIC_SITE_URL ||
  (process.env.NODE_ENV !== "production" && process.env.CAUSIUS_DEV_URL
    ? process.env.CAUSIUS_DEV_URL
    : CANONICAL_URL);

/**
 * The brand contract (@bitbaum/design-tokens/brand): renaming the product is
 * an edit to this object. `design-tokens-brand-check` in `verify` fails if
 * the name is typed anywhere else more often than the recorded baseline.
 */
export const brand = defineBrand({
  name: "Causius",
  slug: "causius",
  domain: new URL(CANONICAL_URL).host,
  /** The one sentence the product claims. Replace it with the real one. */
  promise: "Causius is in beta.",
  url: siteUrl,
  sourceUrl: "https://github.com/bitbaum/causius",
});

export const SITE = {
  url: siteUrl,
  title: brand.name,
  slug: brand.slug,
} as const;
