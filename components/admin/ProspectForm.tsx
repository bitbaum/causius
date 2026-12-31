"use client";

import { useActionState } from "react";
import type { ProspectState } from "@/app/[locale]/manage/[[...screen]]/actions";
import { TextBox } from "@/components/TextBox";

export type CreateProspect = (state: ProspectState, form: FormData) => Promise<ProspectState>;

const LINES = [
  { name: "organisation", label: "Organisation", required: true },
  { name: "region", label: "Place", required: true },
  { name: "role", label: "Whom to write to, by role", required: true },
  { name: "name", label: "Name (optional)" },
  { name: "email", label: "E-mail address (optional)", type: "email" },
  { name: "signalUrl", label: "The page you read about them on", type: "url", required: true },
] as const;
const WORDS = [
  { name: "signal", label: "What it says there" },
  { name: "hook", label: "First sentence, which fits only them" },
  { name: "ask", label: "The question you end on" },
] as const;

/** One organisation at a time, each with its source. There is no import: nothing here is mass mail. */
export function ProspectForm({ segment, locale, create }: { segment: "sales" | "partners"; locale: string; create: CreateProspect }) {
  const [state, action, pending] = useActionState(create, { ok: true, wrong: [], typed: {} });
  const wrong = (name: string) => state.wrong.includes(name);
  return (
    // A new key after a refusal puts back what was typed: React clears the form.
    <form action={action} key={JSON.stringify(state.typed)} className="adk-form">
      <input type="hidden" name="segment" value={segment} />
      <input type="hidden" name="locale" value={locale} />
      {LINES.map((f) => (
        <label key={f.name} className="adk-set block">
          <span className="adk-strong">{f.label}</span>
          <input name={f.name} type={"type" in f ? f.type : "text"} required={"required" in f} defaultValue={state.typed[f.name]} aria-invalid={wrong(f.name) || undefined} className="adk-input" />
          {wrong(f.name) && <span role="alert" className="adk-danger">Please check this.</span>}
        </label>
      ))}
      {WORDS.map((f) => (
        <div key={f.name} className="adk-set">
          <label htmlFor={`prospect-${f.name}`} className="adk-strong">{f.label}</label>
          <TextBox id={`prospect-${f.name}`} name={f.name} rows={2} required defaultValue={state.typed[f.name]} voiceNote={false} />
          {wrong(f.name) && <span role="alert" className="adk-danger">Please check this.</span>}
        </div>
      ))}
      <label className="adk-set block">
        <span className="adk-strong">Language of the message</span>
        <select name="language" defaultValue={state.typed.language ?? "de"} className="adk-input">
          <option value="de">German</option>
          <option value="en">English</option>
        </select>
      </label>
      <button type="submit" disabled={pending} className="adk-button adk-primary">Add</button>
    </form>
  );
}
