import { isNamedOwner, ownerNamed, type OwnerCandidate } from "@bitbaum/accountkit/auth/managers";

type Env = Readonly<Record<string, string | undefined>>;

/**
 * Whether this account is the owner's: the only one the back office opens for.
 *
 * A deployment that names its owner (`OWNER_ACTOR_IDS`, or `OWNER_EMAILS` for a
 * confirmed address) opens it for that account and no other. Without a name it
 * opens for the `admin` role, which only the "Grant role" workflow or
 * `pnpm run role:grant` gives. `staff` reviews credentials and never gets in.
 */
export function isOwner(user: (OwnerCandidate & { role?: unknown }) | null | undefined, env: Env = process.env): boolean {
  if (!user) return false;
  return ownerNamed(env) ? isNamedOwner(user, env) : user.role === "admin";
}
