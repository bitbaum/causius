/**
 * The police-contact pages (/stopped and /rights) are off until a licensed
 * Swiss defence lawyer has reviewed their text and G has said yes.
 */
export function policeContactEnabled(env: Record<string, string | undefined> = process.env): boolean {
  return env.CAUSIUS_POLICE_CONTACT === "1";
}
