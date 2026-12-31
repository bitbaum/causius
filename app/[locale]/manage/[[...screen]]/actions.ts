"use server";

import { policyFromForm, policyQuery, writePolicy } from "@bitbaum/adminkit/spend";
import { notFound } from "next/navigation";
import { redirect } from "@/i18n/navigation";
import { toLocale } from "@/i18n/routing";
import { isOwner } from "@/lib/admin/owner";
import { getSession } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { addProspect, NewEvent, NewProspect, record } from "@/lib/growth/store";
import { ROUTES } from "@/lib/routes";
import { POLICY_RULES, savePolicy } from "@/lib/spend/policy";

/**
 * A server action is an address anybody can post to, whatever page showed the
 * form, so each of these asks again who is calling.
 */
async function owner(): Promise<string> {
  const session = await getSession();
  if (!session || !isOwner(session.user)) notFound();
  return session.user.id;
}

function back(locale: string, path: string): never {
  return redirect({ href: `${ROUTES.manage}/${path}`, locale: toLocale(locale) }) as never;
}

export async function saveMoneyPolicy(locale: string, form: FormData): Promise<void> {
  const by = await owner();
  const read = policyFromForm(form, POLICY_RULES);
  if (!read.ok) back(locale, `spend?${policyQuery(form, read.field)}#adk-${read.field}`);
  await savePolicy(getDb(), writePolicy(read.policy), by);
  back(locale, "spend?saved=1#adk-policy");
}

export type ProspectState = { ok: boolean; wrong: string[]; typed: Record<string, string> };

/** Answers with what was typed when a field is wrong, so nobody writes it twice. */
export async function createProspect(_: ProspectState, form: FormData): Promise<ProspectState> {
  await owner();
  const typed = Object.fromEntries([...form].flatMap(([k, v]) => (typeof v === "string" && !k.startsWith("$") ? [[k, v]] : [])));
  const read = NewProspect.safeParse(typed);
  if (!read.success) return { ok: false, wrong: [...new Set(read.error.issues.map((i) => String(i.path[0])))], typed };
  await addProspect(getDb(), read.data);
  return back(String(form.get("locale")), read.data.segment);
}

export async function recordGrowth(locale: string, screen: "sales" | "partners" | "marketing", form: FormData): Promise<void> {
  const by = await owner();
  const read = NewEvent.safeParse({ subject: form.get("subject"), kind: form.get("kind") });
  if (read.success) await record(getDb(), read.data, by);
  back(locale, screen);
}
