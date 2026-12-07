"use client";

import { useState } from "react";
import { btnQuiet, link } from "@/components/ui";
import { stripMarkup } from "@/lib/matters/tool-markup";

/**
 * A draft the agent wrote, read in place: wrapped paragraphs, not a download
 * and not a code block whose long lines scroll away. The person can copy the
 * text or download it.
 */

export interface DraftLabels {
  copy: string;
  copied: string;
  copyFailed: string;
  download: string;
  loading: string;
  loadFailed: string;
}

/** The one message the "Rewrite in …" button sends through the normal turn. */
export function rewriteMessage(title: string, language: string): string {
  return `Please rewrite the draft '${title}' in ${language}`;
}

/** Writes `text` with `write` (the clipboard); never throws. */
export async function copyText(text: string, write: (text: string) => Promise<void>): Promise<"copied" | "failed"> {
  try {
    await write(text);
    return "copied";
  } catch {
    return "failed";
  }
}

/** The draft as paragraphs: long lines wrap at the column, whatever the text holds. */
export function DraftText({ text }: { text: string }) {
  // A draft stored before the markup guard shows without it (live, 7 Dec).
  const paragraphs = stripMarkup(text).split(/\n{2,}/).filter((p) => p.trim());
  return (
    <div className="grid max-w-prose gap-3 text-sm leading-relaxed">
      {paragraphs.map((p, i) => (
        <p key={i} className="whitespace-pre-wrap [overflow-wrap:anywhere]">
          {p.trim()}
        </p>
      ))}
    </div>
  );
}

export function DraftView({
  name,
  url,
  labels,
  load = async (u: string) => {
    const r = await fetch(u);
    if (!r.ok) throw new Error(String(r.status));
    return r.text();
  },
  write = (text: string) => navigator.clipboard.writeText(text),
  rewrite,
}: {
  name: string;
  url: string;
  labels: DraftLabels;
  load?: (url: string) => Promise<string>;
  write?: (text: string) => Promise<void>;
  /** For a reader who may write: the draft in their own language, asked in one message. */
  rewrite?: { label: string; onClick: () => void };
}) {
  const [text, setText] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const [state, setState] = useState<"idle" | "copied" | "failed">("idle");

  return (
    <details
      className="group"
      onToggle={(e) => {
        if (!e.currentTarget.open || text !== null) return;
        setFailed(false);
        load(url).then(setText, () => setFailed(true));
      }}
    >
      <summary className="inline-flex min-h-11 cursor-pointer items-center font-medium">{name}</summary>
      <div className="mb-2 grid gap-2 border-l-2 border-border-subtle pl-3">
        {text === null ? (
          <p className="text-sm text-fg-secondary">{failed ? labels.loadFailed : labels.loading}</p>
        ) : (
          <DraftText text={text} />
        )}
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            className={btnQuiet}
            disabled={text === null}
            onClick={async () => setState(await copyText(stripMarkup(text ?? ""), write))}
          >
            {labels.copy}
          </button>
          <a href={url} className={link}>
            {labels.download}
          </a>
          {rewrite && (
            <button type="button" className={btnQuiet} onClick={rewrite.onClick}>
              {rewrite.label}
            </button>
          )}
          <span aria-live="polite" className="text-xs text-fg-secondary">
            {state === "copied" ? labels.copied : state === "failed" ? labels.copyFailed : ""}
          </span>
        </div>
      </div>
    </details>
  );
}
