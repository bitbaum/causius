"use client";

import { useEffect, useRef } from "react";
import { OFFICER_LINES, RIGHTS_CONTENT } from "@/lib/police-contact/content";
import { isCloseKey } from "@/lib/police-contact/screen";

const BLANK = "______";
/** What each blank is for, by line: names for screen readers. */
const BLANK_NAMES: Record<number, string> = { 3: "Name der Angehörigen", 4: "Sprache" };

/** Held up to the officer: German, black on white, nothing else on the screen. */
export function OfficerView({ onClose }: { onClose: () => void }) {
  const { ui, optionalPocket } = RIGHTS_CONTENT.de;
  const close = useRef<HTMLButtonElement>(null);
  const onCloseNow = useRef(onClose);

  useEffect(() => {
    onCloseNow.current = onClose;
  }, [onClose]);

  useEffect(() => {
    close.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (isCloseKey(e.key)) onCloseNow.current();
    };
    window.addEventListener("keydown", onKey);

    // The screen stays lit while it is being read, where the browser allows it.
    let done = false;
    let lock: WakeLockSentinel | undefined;
    void (async () => {
      try {
        lock = await navigator.wakeLock?.request("screen");
        if (done) await lock?.release();
      } catch {
        // Not required.
      }
    })();

    return () => {
      done = true;
      window.removeEventListener("keydown", onKey);
      lock?.release().catch(() => {});
    };
  }, []);

  return (
    <div role="dialog" aria-modal="true" aria-label="Für die Polizei" lang="de" className="pc-officer">
      <div className="mx-auto grid max-w-xl gap-6 px-5 py-5">
        <button ref={close} type="button" onClick={onClose} className="min-h-14 justify-self-end border-2 border-black px-5 text-lg font-bold">
          ✕ {ui.close}
        </button>
        <ol className="grid gap-6 text-2xl font-semibold leading-snug">
          {OFFICER_LINES.map((line, i) => {
            const [before, after] = line.split(BLANK);
            return (
              <li key={line}>
                {before}
                {after !== undefined && (
                  <>
                    <input type="text" aria-label={BLANK_NAMES[i]} autoComplete="off" spellCheck={false} size={14} />
                    {after}
                  </>
                )}
              </li>
            );
          })}
        </ol>
        <p className="text-base">
          <span className="block text-sm font-bold uppercase">{ui.optional}</span>
          {optionalPocket.de}
        </p>
      </div>
    </div>
  );
}
