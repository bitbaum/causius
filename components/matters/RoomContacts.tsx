"use client";

import { useLocale, useTranslations } from "next-intl";
import { useState, type FormEvent } from "react";
import { TextBox } from "@/components/TextBox";
import { btnPrimary, btnQuiet, field, link } from "@/components/ui";
import { formatDate } from "@/lib/case";
import { zurichToday } from "@/lib/dates";
import type { ContactChange, ContactView } from "@/lib/matters/contacts";
import { CONTACT_KINDS, ROOM_RIGHTS, type RoomRole } from "@/lib/matters/room-policy";
import { API } from "@/lib/routes";

/** How many contacts show before "Show all": the latest are what a client opens the room for. */
const LATEST = 3;

type Doc = { id: string; name: string };
type Action = "edit" | "hide" | "ask" | "answer";
type Send = (change: ContactChange) => Promise<boolean>;

/**
 * Whom the people in the room talked to outside it. For the client this
 * answers "what is being done for me?" without having to ask.
 */
export function RoomContacts({ id, role, contacts, documents, onChange }: {
  id: string;
  role: RoomRole;
  contacts: ContactView[];
  documents: Doc[];
  onChange: () => Promise<void>;
}) {
  const t = useTranslations("RoomContacts");
  const [adding, setAdding] = useState(false);
  const [all, setAll] = useState(false);
  const [failed, setFailed] = useState(false);
  const rights = ROOM_RIGHTS[role];

  const send: Send = async (change) => {
    setFailed(false);
    const r = await fetch(API.matterContacts(id), {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(change),
    }).catch(() => null);
    if (!r?.ok) {
      setFailed(true);
      return false;
    }
    await onChange();
    return true;
  };
  // A question waiting for an answer is never folded away.
  const shown = all ? contacts : contacts.filter((c, n) => n < LATEST || c.waiting);

  return (
    <section className="my-5 grid gap-4 border-b border-border-subtle pb-5" aria-labelledby="contacts-title">
      <div className="grid gap-1">
        <h2 id="contacts-title" className="text-lg font-semibold tracking-tight">{t("title")}</h2>
        <p className="max-w-prose text-sm text-fg-secondary">{t(contacts.length ? "lead" : "empty")}</p>
      </div>
      {rights.write && !adding && (
        <button type="button" className={`${btnQuiet} justify-self-start`} onClick={() => setAdding(true)}>{t("add")}</button>
      )}
      {adding && <EntryForm documents={documents} onCancel={() => setAdding(false)} send={send} />}
      {failed && <p role="alert" className="text-sm text-accent">{t("failed")}</p>}
      {shown.length > 0 && (
        <ol className="grid gap-4">
          {shown.map((c) => (
            <Contact key={c.id} contact={c} role={role} documents={documents} matterId={id} send={send} />
          ))}
        </ol>
      )}
      {!all && shown.length < contacts.length && (
        <button type="button" className={`${btnQuiet} justify-self-start`} onClick={() => setAll(true)}>{t("showAll", { count: contacts.length })}</button>
      )}
    </section>
  );
}

function Contact({ contact: c, role, documents, matterId, send }: { contact: ContactView; role: RoomRole; documents: Doc[]; matterId: string; send: Send }) {
  const t = useTranslations("RoomContacts");
  const locale = useLocale();
  const [open, setOpen] = useState<Action | null>(null);
  const rights = ROOM_RIGHTS[role];
  const doc = documents.find((d) => d.id === c.shown?.documentId);
  const who = (by: ContactView["by"]) => (by.alias ? t("member", { role: t(`role.${by.role}`), alias: by.alias }) : t(`role.${by.role}`));
  const close = () => setOpen(null);

  const may: Record<Action, boolean> = {
    edit: c.mine && rights.write,
    hide: c.mine && rights.hide && !c.hidden,
    ask: !c.mine && role === "client",
    answer: role !== "client" && rights.write && c.waiting,
  };
  const actions = (["edit", "hide", "ask", "answer"] as const).filter((a) => may[a]);

  if (open === "edit" && c.shown) {
    return (
      <li>
        <EntryForm contact={c} documents={documents} onCancel={close} send={send} />
      </li>
    );
  }
  return (
    <li className="grid gap-1 border-l-2 border-border pl-4 text-sm">
      <p className="text-fg-secondary">{formatDate(c.date, locale)} · {t(`kind.${c.kind}`)} · {who(c.by)}</p>
      {c.shown && (
        <>
          <p className="break-words font-medium">{c.shown.with}</p>
          <p className="break-words">{c.shown.line}</p>
          {doc && <a href={API.matterDocument(matterId, doc.id)} className={`${link} inline-flex min-h-11 items-center justify-self-start`}>{doc.name}</a>}
        </>
      )}
      {c.hidden && (
        <p className="break-words">{t(c.mine ? "hiddenByYou" : "hidden", { reason: c.hidden.reason })}</p>
      )}
      {c.earlier.length > 0 && (
        <details>
          <summary className="min-h-9 cursor-pointer py-2 text-fg-secondary">{t("earlier", { count: c.earlier.length })}</summary>
          <ul className="grid gap-2">
            {c.earlier.map((v) => (
              <li key={v.at} className="break-words text-fg-secondary">
                {formatDate(v.date, locale)} · {t(`kind.${v.kind}`)} · {v.with}: {v.line}
              </li>
            ))}
          </ul>
        </details>
      )}
      {c.talk.map((said) => (
        <p key={`${said.action}${said.at}`} className="break-words"><span className="text-fg-secondary">{who(said.by)}:</span> {said.text}</p>
      ))}
      {c.waiting && <p className="text-fg-secondary">{t("waiting")}</p>}
      {open && open !== "edit" ? (
        <WordsForm
          label={t(`${open}Label`)}
          submit={t(open)}
          maxLength={open === "hide" ? 300 : 1000}
          onCancel={close}
          onSubmit={(text) => send({ action: open, contactId: c.id, text })}
        />
      ) : (
        <div className="flex flex-wrap gap-2 pt-1 empty:hidden">
          {actions.map((a) => <button key={a} type="button" className={btnQuiet} onClick={() => setOpen(a)}>{t(a)}</button>)}
          {c.mine && c.hidden && <button type="button" className={btnQuiet} onClick={() => void send({ action: "show", contactId: c.id })}>{t("show")}</button>}
        </div>
      )}
    </li>
  );
}

function WordsForm({ label, submit, maxLength, onSubmit, onCancel }: { label: string; submit: string; maxLength: number; onSubmit: (text: string) => Promise<boolean>; onCancel: () => void }) {
  const t = useTranslations("RoomContacts");
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  async function go(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    if (await onSubmit(text)) onCancel();
    setBusy(false);
  }
  return (
    <form className="grid max-w-prose gap-3 pt-2" onSubmit={go}>
      <TextBox label={label} value={text} onValueChange={setText} rows={2} maxLength={maxLength} voice={false} />
      <div className="flex flex-wrap gap-3">
        <button type="submit" className={btnPrimary} disabled={busy || text.trim().length < 3}>{submit}</button>
        <button type="button" className={btnQuiet} onClick={onCancel}>{t("cancel")}</button>
      </div>
    </form>
  );
}

function EntryForm({ contact, documents, send, onCancel }: { contact?: ContactView; documents: Doc[]; send: Send; onCancel: () => void }) {
  const t = useTranslations("RoomContacts");
  // One id for the entry, kept while it is retried: the server writes it down once.
  const [contactId] = useState(() => contact?.id ?? crypto.randomUUID());
  const [entry, setEntry] = useState(() => ({
    date: contact?.date ?? zurichToday(),
    kind: contact?.kind ?? CONTACT_KINDS[0],
    with: contact?.shown?.with ?? "",
    line: contact?.shown?.line ?? "",
    documentId: contact?.shown?.documentId ?? null,
  }));
  const [busy, setBusy] = useState(false);
  const set = (part: Partial<typeof entry>) => setEntry((now) => ({ ...now, ...part }));
  async function go(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    if (await send({ action: contact ? "edit" : "log", contactId, entry })) onCancel();
    setBusy(false);
  }
  return (
    <form className="grid max-w-prose gap-3 text-sm" onSubmit={go}>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="grid gap-1 font-medium">
          {t("date")}
          <input type="date" className={field} required max={zurichToday()} value={entry.date} onChange={(e) => set({ date: e.target.value })} />
        </label>
        <label className="grid gap-1 font-medium">
          {t("how")}
          <select className={field} value={entry.kind} onChange={(e) => set({ kind: CONTACT_KINDS.find((k) => k === e.target.value) ?? "other" })}>
            {CONTACT_KINDS.map((k) => <option key={k} value={k}>{t(`kind.${k}`)}</option>)}
          </select>
        </label>
      </div>
      <TextBox label={t("with")} multiline={false} value={entry.with} onValueChange={(v) => set({ with: v })} maxLength={200} voice={false} />
      <TextBox label={t("line")} value={entry.line} onValueChange={(v) => set({ line: v })} rows={2} maxLength={300} voice={false} />
      {documents.length > 0 && (
        <label className="grid gap-1 font-medium">
          {t("document")}
          <select className={field} value={entry.documentId ?? ""} onChange={(e) => set({ documentId: e.target.value || null })}>
            <option value="">{t("noDocument")}</option>
            {documents.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
          </select>
        </label>
      )}
      <div className="flex flex-wrap gap-3">
        <button type="submit" className={btnPrimary} disabled={busy || !entry.with.trim() || !entry.line.trim()}>{t("save")}</button>
        <button type="button" className={btnQuiet} onClick={onCancel}>{t("cancel")}</button>
      </div>
    </form>
  );
}
