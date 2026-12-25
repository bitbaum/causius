"use client";

import { DictationField, type DictationFieldProps } from "@bitbaum/chatkit/react";
import "@bitbaum/chatkit/styles.css";
import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { ROUTES } from "@/lib/routes";
import { useDictationVoice } from "./useDictationVoice";

/**
 * Every place a person types words that is not a conversation: chatkit's
 * DictationField, so the microphone, the 16px text and the take-back are the
 * package's. Where speech goes is useDictationVoice's, and — as in the composer — the
 * field says before the first take that a voice cannot be anonymised.
 */
export function TextBox({
  hint,
  voice,
  voiceNote = true,
  ...props
}: DictationFieldProps & {
  /** `false` where the page shows `<VoiceNote />` once for several fields. */
  voiceNote?: boolean;
}) {
  const t = useTranslations("Chat");
  const dictation = useDictationVoice();
  const speaks = voice !== false && voiceNote;
  return (
    <>
      <DictationField
        {...props}
        voice={voice === false ? false : (voice ?? dictation.voice)}
        hint={
          hint || speaks ? (
            <>
              {hint}
              {hint && speaks ? " " : null}
              {speaks && <VoiceNoteWords />}
            </>
          ) : undefined
        }
        labels={{
          voice: t("voice"),
          voiceStop: t("voiceStop"),
          cancelRecording: t("cancelRecording"),
          confirmRecording: t("confirmRecording"),
          listening: t("listening"),
          transcribing: t("transcribing"),
          dismiss: t("dismiss"),
          retryTake: t("retryTake"),
          dictation: {
            mic: t("dictMic"),
            silence: dictation.nothingHeard,
            unavailable: t("dictUnavailable"),
            fileTooLarge: t("dictFileTooLarge"),
          },
          ...props.labels,
        }}
      />
      {voice !== false && dictation.gate}
    </>
  );
}

function VoiceNoteWords() {
  const t = useTranslations("Chat");
  return (
    <>
      {t("voiceNote")}{" "}
      <Link href={ROUTES.security} className="text-link">
        {t("voiceWhy")}
      </Link>
    </>
  );
}

/** The speech note, once, under a group of fields that each pass `voiceNote={false}`. */
export function VoiceNote() {
  return (
    <p className="text-xs text-fg-secondary">
      <VoiceNoteWords />
    </p>
  );
}
