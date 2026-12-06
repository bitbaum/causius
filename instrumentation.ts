/**
 * Starts the turn runner when the server starts, so a turn a restart
 * interrupted is picked up again without anyone opening the page. The
 * server's first request does the same; this only makes it sooner.
 */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { dbConfigured, getDb } = await import("./lib/db");
  const { encryptionConfigured, masterKey } = await import("./lib/crypto");
  if (!dbConfigured() || !encryptionConfigured()) return;
  const { turnRunner } = await import("./lib/matters/turns");
  turnRunner(getDb(), masterKey(), process.env);
}
