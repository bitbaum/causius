"use client";

import { useState } from "react";
import { btnQuiet, link } from "@/components/ui";
import { localeEnglishNames, locales, type Locale } from "@/i18n/routing";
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

/** One "Rewrite in …" choice. */
export interface RewriteChoice {
  locale: Locale;
  label: string;
  onClick: () => void;
}

/**
 * The rewrite choices of a draft (round 4, item 14): each click sends one
 * message through the normal turn. Never the language the draft is in (D4):
 * the reader's language first when that is another one, else the next of the
 * four. A draft whose language cannot be told is taken to be in the reader's.
 */
export function rewriteChoices(name: string, ui: Locale, draft: Locale | undefined, send: (message: string) => void, label: (l: Locale) => string): RewriteChoice[] {
  const written = draft ?? ui;
  const from = locales.indexOf(written);
  const next = [...locales.slice(from + 1), ...locales.slice(0, from)];
  return [...next.filter((l) => l === ui), ...next.filter((l) => l !== ui)].map((l) => ({
    locale: l,
    label: label(l),
    onClick: () => send(rewriteMessage(name, localeEnglishNames[l])),
  }));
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
  /** For a reader who may write: the draft rewritten in a language, asked in one message. The first choice shows on the row. */
  rewrite?: { menuLabel: string; choices: RewriteChoice[] };
}) {
  const [text, setText] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const [state, setState] = useState<"idle" | "copied" | "failed">("idle");

  const [expanded, setExpanded] = useState(false);
  const [first, ...others] = rewrite?.choices ?? [];
  return (
    <div className="grid gap-1">
      <div className="flex flex-wrap items-start gap-x-3">
        <button
          type="button"
          className="inline-flex min-h-11 items-center text-start font-medium underline-offset-4 hover:underline"
          aria-expanded={expanded}
          onClick={() => {
            setExpanded(!expanded);
            if (expanded || text !== null) return;
            setFailed(false);
            load(url).then(setText, () => setFailed(true));
          }}
        >
          {name}
        </button>
      {first && (
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" lang={first.locale} className={btnQuiet} onClick={first.onClick}>
            {first.label}
          </button>
          {others.length > 0 && (
            <details className="relative">
              <summary className="inline-flex min-h-11 cursor-pointer list-none items-center px-2 text-xs font-semibold text-fg-secondary [&::-webkit-details-marker]:hidden">
                {rewrite!.menuLabel}
              </summary>
              <div className="absolute right-0 top-full z-20 mt-1 grid min-w-48 border border-border bg-surface-overlay p-1">
                {others.map((c) => (
                  <button key={c.locale} type="button" lang={c.locale} className={`${btnQuiet} justify-start`} onClick={c.onClick}>
                    {c.label}
                  </button>
                ))}
              </div>
            </details>
          )}
        </div>
      )}
      </div>
      {expanded && (
        <div className="fab-gutter mb-2 grid gap-2 border-l-2 border-border-subtle pl-3">
          {text === null ? (
            <p className="text-sm text-fg-secondary">{failed ? labels.loadFailed : labels.loading}</p>
          ) : (
            <DraftText text={text} />
          )}
          <div className="flex flex-wrap items-center gap-3">
            <button type="button" className={btnQuiet} disabled={text === null} onClick={async () => setState(await copyText(stripMarkup(text ?? ""), write))}>
              {labels.copy}
            </button>
            <a href={url} className={link}>{labels.download}</a>
            <span aria-live="polite" className="text-xs text-fg-secondary">
              {state === "copied" ? labels.copied : state === "failed" ? labels.copyFailed : ""}
            </span>
          </div>
        </div>
      )}
    </div>
  );
}
