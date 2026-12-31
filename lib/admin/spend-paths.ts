import { appPaidCaps, fleetPaidCaps, freeChain, paidDisabled, paidOptedIn } from "@bitbaum/ai-kit";
import { spendSafety, type SpendPathSpec } from "@bitbaum/adminkit/spend";

/** Every way this deployment can run up a bill. The verdicts are `@bitbaum/adminkit/spend`'s; names of settings, never values. */
type PathId = "models" | "voice" | "mail" | "own-key";

export const PATH_WORDS: Record<PathId, { name: string; what: string }> = {
  models: { name: "Models for letters and matters", what: "Free models only. It costs money only if one of these accounts is on a paid plan." },
  voice: { name: "Server dictation", what: "Runs only when the customer's own payments leave room for the take." },
  mail: { name: "Account mails", what: "Sign-in links, address checks, password resets." },
  "own-key": { name: "A person's own key", what: "Bills the person, never us." },
};

export function safety(env: Record<string, string | undefined> = process.env) {
  const paths: SpendPathSpec<PathId>[] = [
    { id: "models", kind: "account", keys: [...new Set(freeChain("CAUSIUS").map((provider) => provider.keyEnv))] },
    { id: "voice", kind: "account", keys: ["GROQ_API_KEY"] },
    { id: "mail", kind: "account", keys: ["RESEND_API_KEY"] },
    { id: "own-key", kind: "never" },
  ];
  return spendSafety(env, {
    gate: { killSwitch: paidDisabled(env), optedIn: paidOptedIn("CAUSIUS", env), killSwitchName: "AI_PAID_DISABLED=0", optInName: "CAUSIUS_AI_PAID_OK=1" },
    caps: { app: appPaidCaps("CAUSIUS", env), fleet: fleetPaidCaps(env) },
    paths,
  });
}
