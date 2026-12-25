"use client";

import { useLocale, useTranslations } from "next-intl";
import { useCallback, useState } from "react";
import { Link } from "@/i18n/navigation";
import { sendTake, speechKey } from "@/lib/dictation";
import { ROUTES } from "@/lib/routes";
import { useOwnModel } from "@/lib/store";
import { btnQuiet } from "./ui";

/**
 * The microphone's settings for every text box, in one place.
 *
 * Speaking is free where the browser recognises speech itself, so that goes
 * first, in the page's language. A person with their own Groq key is
 * transcribed on that key. Where the browser cannot do it, the take is sent to
 * the server, which refuses it unless the account pays: chatkit then has no
 * words to add and shows `nothingHeard`, which says why, and `gate` is the one
 * button under the box.
 */
export function useDictationVoice() {
  const t = useTranslations("Chat");
  const locale = useLocale();
  const own = useOwnModel();
  const [gated, setGated] = useState(false);

  const transcribe = useCallback(
    async (audio: Blob, lang: string) => {
      const said = await sendTake(audio, lang, own);
      setGated(said === null);
      // Not thrown: chatkit offers "try this recording again" for an error, and it could only fail again.
      return said ?? "";
    },
    [own],
  );

  const refused = gated && !speechKey(own);
  return {
    voice: { transcribe, lang: locale, prefer: speechKey(own) ? ("server" as const) : ("browser" as const) },
    nothingHeard: refused ? t("dictGate") : t("dictSilence"),
    /** Render under the box. */
    gate: refused ? (
      <Link href={ROUTES.ownModel} className={`${btnQuiet} justify-self-start self-start`}>
        {t("dictGateAction")}
      </Link>
    ) : null,
  };
}
