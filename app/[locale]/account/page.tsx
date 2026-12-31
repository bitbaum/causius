import type { Metadata } from "next";
import { headers } from "next/headers";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { isDeliverable, isStaff, signInMethods } from "@bitbaum/accountkit/auth";
import { ProfilePrivacyCard } from "@/components/account/ProfilePrivacyCard";
import { AccountPanel } from "@/components/auth/AccountPanel";
import { OwnModelSettings } from "@/components/OwnModelSettings";
import { ComplianceNotice } from "@/components/site/ComplianceNotice";
import { btnPrimary, btnQuiet, card, link, shell } from "@/components/ui";
import { Link, redirect } from "@/i18n/navigation";
import { toLocale } from "@/i18n/routing";
import { summarizeUserProfile } from "@/lib/account-profile";
import { isOwner } from "@/lib/admin/owner";
import { getAuth, getSession } from "@/lib/auth";
import { encryptionConfigured, masterKey } from "@/lib/crypto";
import { zurichToday } from "@/lib/dates";
import { dbConfigured, getDb } from "@/lib/db";
import { helperRequests } from "@/lib/helpers/engagements";
import { ownHelper } from "@/lib/helpers/store";
import { mailConfigured } from "@/lib/mail";
import { listMatters } from "@/lib/matters/store";
import { ROUTES } from "@/lib/routes";

type Props = { params: Promise<{ locale: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const t = await getTranslations({
    locale: toLocale((await params).locale),
    namespace: "Account",
  });
  return { title: t("title"), robots: { index: false } };
}

/**
 * Signed-in profile & personal legal command hub:
 * calm daily overview (matters, deadlines, approvals), helper identity,
 * browser privacy shield, security posture, and sign-in/model settings.
 */
export default async function AccountPage({ params }: Props) {
  const locale = toLocale((await params).locale);
  setRequestLocale(locale);
  const t = await getTranslations("Account");
  const hub = await getTranslations("AccountHub");
  const session = await getSession();
  if (!session) {
    return redirect({
      href: `${ROUTES.signIn}?next=${encodeURIComponent(ROUTES.account)}`,
      locale,
    });
  }

  const accounts = await getAuth()
    .api.listUserAccounts({ headers: await headers() })
    .catch(() => []);
  const user = session.user as typeof session.user & {
    role?: string;
    twoFactorEnabled?: boolean | null;
  };
  const displayName = user.name ?? "";
  const deliverableEmail = isDeliverable(user.email) ? user.email : null;
  const role = user.role ?? "customer";
  const today = zurichToday();

  const canReadSealed = dbConfigured() && encryptionConfigured();
  const [matters, helper, requests] = await Promise.all([
    canReadSealed
      ? listMatters(getDb(), masterKey(), user.id, today).catch(() => [])
      : Promise.resolve([]),
    dbConfigured() ? ownHelper(getDb(), user.id).catch(() => null) : Promise.resolve(null),
    canReadSealed
      ? helperRequests(getDb(), masterKey(), user.id).catch(() => [])
      : Promise.resolve([]),
  ]);

  const pendingHelperRequests = requests.filter((r) => r.status === "requested").length;
  const linked = accounts.map((a) => a.providerId);
  const summary = summarizeUserProfile({
    name: displayName,
    email: deliverableEmail,
    emailVerified: Boolean(user.emailVerified),
    twoFactorEnabled: Boolean(user.twoFactorEnabled),
    linkedProviders: linked,
    matters,
    helper,
    pendingHelperRequests,
    today,
  });

  const staff = isStaff(role);
  const roleLabel = ["customer", "helper", "professional", "staff", "admin"].includes(role)
    ? t(`roles.${role}`)
    : role;

  return (
    <main className={`${shell} grid gap-10 py-10 sm:py-14`}>
      <ComplianceNotice screen="account" className="" />
      {/* Identity & calm daily status */}
      <section className={`${card} bg-surface-public grid gap-6`}>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-center gap-4">
            <div
              aria-hidden="true"
              className="flex h-14 w-14 shrink-0 items-center justify-center rounded-surface border border-border bg-surface-public font-mono text-lg font-semibold text-fg-primary"
            >
              {summary.initials}
            </div>
            <div>
              <p className="kicker">{hub("kicker")}</p>
              <h1 className="headline mt-1 text-2xl sm:text-3xl">
                {displayName || t("title")}
              </h1>
              <p className="mt-1 text-sm text-fg-secondary">
                {deliverableEmail ?? t("noEmail")} · {roleLabel}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {isOwner(user) && (
              <Link href={ROUTES.manage} className={btnQuiet}>
                {hub("manage")}
              </Link>
            )}
            {staff && (
              <Link href={ROUTES.review} className={btnQuiet}>
                {hub("staffReview")}
              </Link>
            )}
            <a href="#security" className={btnQuiet}>
              {hub("securityScore", {
                done: summary.security.completed,
                total: summary.security.total,
              })}
            </a>
          </div>
        </div>

        <div
          className={`rounded-control border p-4 ${
            summary.calmState === "action_needed"
              ? "border-accent bg-accent/5"
              : "border-border-subtle"
          }`}
        >
          <p className="text-sm font-semibold text-fg-primary">
            {hub(`calm.${summary.calmState}.title`)}
          </p>
          <p className="mt-1 text-sm text-fg-secondary">
            {summary.calmState === "action_needed"
              ? hub("calm.action_needed.detail", {
                  approvals: summary.pendingApprovalsTotal,
                  overdue: summary.overdueCount,
                  requests: pendingHelperRequests,
                })
              : summary.upcomingDeadlines[0]
                ? hub("calm.upcoming.detail", {
                    days: summary.upcomingDeadlines[0].daysLeft,
                    title: summary.upcomingDeadlines[0].matterTitle,
                  })
                : hub("calm.all_clear.detail")}
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <Link href={ROUTES.matters} className={btnPrimary}>
            {hub("actions.matters")}
          </Link>
          <Link href={ROUTES.settlement} className={btnQuiet}>
            {hub("actions.settlement")}
          </Link>
          <Link href={ROUTES.clause} className={btnQuiet}>
            {hub("actions.clause")}
          </Link>
          <Link href={ROUTES.newCase} className={btnQuiet}>
            {hub("actions.quickCheck")}
          </Link>
        </div>
      </section>

      {/* Operational grid: Matters/Deadlines + Helper Identity */}
      <section className="grid gap-6 lg:grid-cols-2">
        <div className={`${card} flex flex-col justify-between gap-5`}>
          <div className="grid gap-4">
            <div className="flex items-center justify-between gap-2">
              <span className="kicker">{hub("matters.kicker")}</span>
              <Link href={ROUTES.matters} className={`${link} text-xs`}>
                {hub("matters.viewAll")}
              </Link>
            </div>

            <dl className="grid grid-cols-3 gap-3 border-b border-border-subtle pb-4">
              <div>
                <dt className="text-xs text-fg-tertiary">{hub("matters.open")}</dt>
                <dd className="mt-1 font-mono text-2xl font-semibold text-fg-primary">
                  {summary.openMattersCount}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-fg-tertiary">{hub("matters.approvals")}</dt>
                <dd className="mt-1 font-mono text-2xl font-semibold text-fg-primary">
                  {summary.pendingApprovalsTotal}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-fg-tertiary">{hub("matters.helping")}</dt>
                <dd className="mt-1 font-mono text-2xl font-semibold text-fg-primary">
                  {summary.helperMattersCount}
                </dd>
              </div>
            </dl>

            {summary.upcomingDeadlines.length > 0 ? (
              <div className="grid gap-2">
                <h2 className="text-xs font-semibold uppercase tracking-wide text-fg-tertiary">
                  {hub("matters.nextDeadlines")}
                </h2>
                <ul className="divide-y divide-border-subtle">
                  {summary.upcomingDeadlines.map((d) => (
                    <li key={d.matterId} className="py-2.5">
                      <Link
                        href={ROUTES.matterById(d.matterId)}
                        className="flex items-baseline justify-between gap-3 transition-colors hover:text-accent"
                      >
                        <span className="min-w-0 truncate text-sm font-medium text-fg-primary">
                          {d.matterTitle} — {d.label}
                        </span>
                        <span className="shrink-0 font-mono text-xs text-fg-secondary">
                          {d.date} ({hub("matters.daysLeft", { count: d.daysLeft })})
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            ) : (
              <p className="text-sm text-fg-secondary">{hub("matters.noDeadlines")}</p>
            )}
          </div>
        </div>

        <div className={`${card} flex flex-col justify-between gap-5`}>
          <div className="grid gap-4">
            <span className="kicker">{hub("helper.kicker")}</span>
            {summary.helper ? (
              <>
                <div>
                  <h2 className="text-lg font-semibold text-fg-primary">{summary.helper.name}</h2>
                  <p className="mt-1 text-sm text-fg-secondary">
                    {hub(`helper.status.${summary.helper.status}`)}
                  </p>
                </div>
                <dl className="grid grid-cols-3 gap-3 border-t border-border-subtle pt-4">
                  <div>
                    <dt className="text-xs text-fg-tertiary">{hub("helper.checked")}</dt>
                    <dd className="mt-1 font-mono text-xl font-semibold text-fg-primary">
                      {summary.helper.checkedCredentials}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-fg-tertiary">{hub("helper.stated")}</dt>
                    <dd className="mt-1 font-mono text-xl font-semibold text-fg-primary">
                      {summary.helper.statedCredentials}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-fg-tertiary">{hub("helper.requests")}</dt>
                    <dd className="mt-1 font-mono text-xl font-semibold text-fg-primary">
                      {summary.helper.pendingRequests}
                    </dd>
                  </div>
                </dl>
              </>
            ) : (
              <div>
                <h2 className="text-lg font-semibold text-fg-primary">{hub("helper.emptyTitle")}</h2>
                <p className="mt-2 text-sm leading-relaxed text-fg-secondary">
                  {hub("helper.emptyBody")}
                </p>
              </div>
            )}
          </div>

          <div className="flex flex-wrap gap-2 border-t border-border-subtle pt-4">
            <Link href={ROUTES.helperDesk} className={btnQuiet}>
              {summary.helper ? hub("helper.openDesk") : hub("helper.becomeHelper")}
            </Link>
            {summary.helper && summary.helper.status === "listed" && (
              <Link href={ROUTES.helperById(summary.helper.id)} className={btnQuiet}>
                {hub("helper.viewPublic")}
              </Link>
            )}
          </div>
        </div>
      </section>

      {/* Privacy shield & browser-local vault */}
      <ProfilePrivacyCard accountName={displayName} />

      {/* Sign-in, security & account lifecycle (AccountKit) */}
      <section id="security" className="grid gap-4 scroll-mt-8">
        <div>
          <span className="kicker">{hub("securitySection.kicker")}</span>
          <h2 className="mt-1 text-2xl font-semibold text-fg-primary">
            {hub("securitySection.title")}
          </h2>
          <ul className="mt-3 flex flex-wrap gap-3 text-xs text-fg-secondary">
            <li className="rounded-control border border-border px-2.5 py-1">
              {summary.security.emailVerified ? "✓" : "○"} {hub("securitySection.email")}
            </li>
            <li className="rounded-control border border-border px-2.5 py-1">
              {summary.security.twoFactorEnabled ? "✓" : "○"} {hub("securitySection.twoFactor")}
            </li>
            <li className="rounded-control border border-border px-2.5 py-1">
              {summary.security.hasLinkedMethod ? "✓" : "○"} {hub("securitySection.methods")}
            </li>
          </ul>
        </div>
        <AccountPanel
          user={{
            name: displayName,
            email: deliverableEmail,
            emailVerified: Boolean(user.emailVerified),
            role,
            twoFactorEnabled: Boolean(user.twoFactorEnabled),
          }}
          linked={linked}
          methods={signInMethods(process.env, mailConfigured())}
          accountPath={`/${locale}${ROUTES.account}`}
          homePath={`/${locale}`}
        />
      </section>

      {/* Own AI model */}
      <section id="ai" className="grid gap-4 scroll-mt-8">
        <div>
          <span className="kicker">{hub("modelSection.kicker")}</span>
          <h2 className="mt-1 text-2xl font-semibold text-fg-primary">
            {hub("modelSection.title")}
          </h2>
        </div>
        <OwnModelSettings />
      </section>
    </main>
  );
}
