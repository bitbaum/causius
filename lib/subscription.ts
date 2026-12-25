/**
 * Whether an account pays for Causius, decided in this one place.
 *
 * The money rule: a call that costs Causius money runs only for a paying
 * account. Causius sells no subscription yet, so there is no record to read
 * and nobody has one. When subscriptions go on sale (`@bitbaum/paykit`'s
 * entitlement), read the stored entitlement here; every gate follows.
 * It must keep answering false for anything it cannot confirm.
 */
export async function hasActiveSubscription(actorId: string): Promise<boolean> {
  void actorId;
  return false;
}
