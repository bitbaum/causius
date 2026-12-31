import { caseSpaceEnabled } from "@/lib/matters/room-policy";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { AskForHelp } from "@/components/helpers/AskForHelp";
import { CredentialBadges } from "@/components/helpers/CredentialBadges";
import { hostOf, languageList, placeList } from "@/components/helpers/labels";
import { EntryLinks } from "@/components/site/EntryLinks";
import { ComplianceNotice } from "@/components/site/ComplianceNotice";
import { btnPrimary, card, eyebrow, link, shell } from "@/components/ui";
import { Link } from "@/i18n/navigation";
import { toLocale } from "@/i18n/routing";
import { auth } from "@/lib/auth";
import { formatDate } from "@/lib/case";
import { dbConfigured, getDb } from "@/lib/db";
import { kindLabel, representsIn } from "@/lib/helpers/badges";
import { COURT_QUERY } from "@/lib/helpers/directory";
import { publicHelper } from "@/lib/helpers/store";
import { jurisdictionLabel } from "@/lib/jurisdictions";
import { ROUTES } from "@/lib/routes";

export const dynamic = "force-dynamic";

type Props = {
  params: Promise<{ locale: string; id: string }>;
  searchParams: Promise<{ matter?: string }>;
};

async function load(id: string) {
  return dbConfigured() ? publicHelper(getDb(), id) : null;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale, id } = await params;
  const helper = await load(id);
  const t = await getTranslations({ locale: toLocale(locale), namespace: "Helper" });
  return helper ? { title: t("metaTitle", { name: helper.name }), description: helper.headline || undefined } : {};
}

/**
 * One provider, in public: every credential with its badge, and for a checked
 * admission the signed attestation anyone can verify, never the name behind
 * it. Who is not a register-checked lawyer is not offered for court work, and
 * the page says where to find one.
 */
export default async function HelperPage({ params, searchParams }: Props) {
  const { locale: raw, id } = await params;
  const locale = toLocale(raw);
  setRequestLocale(locale);
  const helper = await load(id);
  if (!helper) notFound();
  const t = await getTranslations("Helper");
  const p = await getTranslations("Professions");
  const c = await getTranslations("Credentials");
  const court = representsIn(helper);
  const session = await auth();
  const { matter } = await searchParams;
  const room = caseSpaceEnabled() && matter ? await getTranslations("CaseSpace") : null;
  const facts = [
    { label: t("places"), value: placeList(helper.jurisdictions, locale) },
    { label: t("languages"), value: languageList(helper.languages, locale) },
    { label: t("areas"), value: helper.areas.map((a) => p(`areas.${a}`)).join(" · ") },
  ].filter((f) => f.value);

  return (
    <main className={`${shell} py-10 sm:py-14`}>
      <Link href={ROUTES.helpers} className={`${link} inline-flex min-h-11 items-center text-sm`}>
        &larr; {t("back")}
      </Link>
      <p className={`${eyebrow} mt-6`}>{p(`label.${kindLabel(helper.kind, helper)}`)}</p>
      <h1 className="mt-3 headline text-4xl sm:text-5xl">{helper.name}</h1>
      {helper.headline && <p className="mt-4 max-w-prose text-lg text-fg-secondary">{helper.headline}</p>}
      <ComplianceNotice screen="helpers/[id]" />

      <div className="mt-10 grid gap-8 lg:grid-cols-[3fr_2fr]">
        <div className="grid content-start gap-8">
          <dl className="grid gap-4 sm:grid-cols-3">
            {facts.map((f) => (
              <div key={f.label}>
                <dt className="kicker">{f.label}</dt>
                <dd className="mt-1">{f.value}</dd>
              </div>
            ))}
          </dl>
          {helper.bio && <p className="max-w-prose whitespace-pre-line leading-relaxed">{helper.bio}</p>}
          <section className="grid gap-2">
            <h2 className="kicker">{t("credentials")}</h2>
            <CredentialBadges credentials={helper.credentials} />
          </section>
          {court.length > 0 ? (
            <p className="text-sm text-fg-secondary">{c("court", { places: placeList(court, locale) })}</p>
          ) : (
            <p className="text-sm text-fg-secondary">
              {helper.kind === "ai" ? p("kinds.ai.does") : c("noCourt")}{" "}
              <Link href={{ pathname: ROUTES.helpers, query: COURT_QUERY }} className={link}>
                {c("courtLink")}
              </Link>
            </p>
          )}
          {helper.serviceUrl && (
            <p>
              <a href={helper.serviceUrl} rel="noopener noreferrer" className={link}>
                {t("paid", { host: hostOf(helper.serviceUrl) })}
              </a>
            </p>
          )}

          {helper.attestations.map((a) => (
            <section key={a.credentialId} className={`${card} grid gap-3 border-status-positive`}>
              <h2 className="font-semibold">{t("checkedTitle")}</h2>
              <p className="text-sm text-fg-secondary">
                {t("checkedBody", { place: jurisdictionLabel(a.jurisdiction, locale), date: formatDate(a.verifiedAt.slice(0, 10), locale) })}
              </p>
              <p className="text-xs text-fg-tertiary">{t("valid", { date: formatDate(a.expiresAt.slice(0, 10), locale) })}</p>
              <details className="text-xs">
                <summary className="cursor-pointer font-medium text-fg-secondary hover:text-fg-primary">
                  {t("inspectToken")}
                </summary>
                <code className="mt-2 block max-h-24 overflow-auto break-all rounded-control bg-surface-raised p-3 font-mono text-xs">
                  {a.token}
                </code>
              </details>
              <Link href={{ pathname: ROUTES.verify, query: { token: a.token } }} className={`${link} inline-flex min-h-11 items-center text-sm`}>
                {t("checkIt")}
              </Link>
            </section>
          ))}
        </div>

        <aside className={`${card} grid content-start gap-4`}>
          {room && matter ? (
            <Link href={{ pathname: ROUTES.matterById(matter), query: { advisor: helper.id } }} className={`${btnPrimary} justify-self-start`}>
              {room("invite")}
            </Link>
          ) : <>
          <h2 className="text-xl font-semibold tracking-tight">{t("ask.title")}</h2>
          <p className="text-xs leading-relaxed text-fg-secondary">{t("ask.privacyHint")}</p>
          {session?.actorId ? (
            <AskForHelp helperId={helper.id} preselect={matter} />
          ) : (
            <>
              <p className="text-sm text-fg-secondary">{t("ask.signIn")}</p>
              <EntryLinks from={ROUTES.helperById(helper.id)} />
            </>
          )}
          </>}
        </aside>
      </div>
    </main>
  );
}
