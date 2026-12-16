import type { OwnHelper } from "./helpers/store";
import type { MatterSummary } from "./matters/store";

/**
 * Pure summary logic for the signed-in user's profile hub (`/account`).
 *
 * Keeps date math, calm-status classification, and security posture checks
 * deterministic and unit-testable without a database or browser.
 */

export type CalmState = "all_clear" | "upcoming" | "action_needed";

export interface UpcomingDeadline {
  matterId: string;
  matterTitle: string;
  date: string;
  label: string;
  daysLeft: number;
  passed: boolean;
}

export interface ProfileSecuritySummary {
  emailVerified: boolean;
  twoFactorEnabled: boolean;
  hasLinkedMethod: boolean;
  completed: number;
  total: number;
}

export interface HelperProfileSummary {
  id: string;
  name: string;
  status: OwnHelper["status"];
  kind: OwnHelper["kind"];
  checkedCredentials: number;
  statedCredentials: number;
  pendingRequests: number;
}

export interface AccountProfileSummary {
  initials: string;
  openMattersCount: number;
  helperMattersCount: number;
  pendingApprovalsTotal: number;
  overdueCount: number;
  upcomingDeadlines: UpcomingDeadline[];
  calmState: CalmState;
  security: ProfileSecuritySummary;
  helper: HelperProfileSummary | null;
}

/** Calendar days from `fromIso` (YYYY-MM-DD) to `toIso` (YYYY-MM-DD). */
export function daysBetween(fromIso: string, toIso: string): number {
  const from = Date.parse(`${fromIso}T00:00:00Z`);
  const to = Date.parse(`${toIso}T00:00:00Z`);
  if (Number.isNaN(from) || Number.isNaN(to)) return 0;
  return Math.round((to - from) / 86_400_000);
}

export function initialsOf(name: string | null | undefined, email: string | null | undefined): string {
  const clean = (name ?? "").trim();
  if (clean) {
    const parts = clean.split(/\s+/).filter(Boolean);
    if (parts.length >= 2) {
      return `${parts[0]![0] ?? ""}${parts[parts.length - 1]![0] ?? ""}`.toUpperCase();
    }
    return clean.slice(0, 2).toUpperCase();
  }
  const mail = (email ?? "").trim();
  return mail ? mail.slice(0, 2).toUpperCase() : "CA";
}

export function summarizeUserProfile(input: {
  name: string;
  email: string | null;
  emailVerified: boolean;
  twoFactorEnabled: boolean;
  linkedProviders: readonly string[];
  matters: readonly MatterSummary[];
  helper: OwnHelper | null;
  pendingHelperRequests: number;
  today: string;
}): AccountProfileSummary {
  const active = input.matters.filter((m) => m.status !== "closed");
  const openMattersCount = active.filter((m) => m.role === "owner").length;
  const helperMattersCount = active.filter((m) => m.role === "helper").length;
  const pendingApprovalsTotal = active.reduce((sum, m) => sum + m.pendingApprovals, 0);

  const deadlines: UpcomingDeadline[] = [];
  let overdueCount = 0;

  for (const m of active) {
    if (!m.nextDue) continue;
    const daysLeft = daysBetween(input.today, m.nextDue.date);
    const passed = Boolean(m.nextDue.passed || daysLeft < 0);
    if (passed) {
      overdueCount += 1;
    } else {
      deadlines.push({
        matterId: m.id,
        matterTitle: m.title,
        date: m.nextDue.date,
        label: m.nextDue.label,
        daysLeft,
        passed: false,
      });
    }
  }

  deadlines.sort((a, b) => a.date.localeCompare(b.date));
  const upcomingDeadlines = deadlines.slice(0, 3);
  const nearest = upcomingDeadlines[0];

  let calmState: CalmState = "all_clear";
  if (
    overdueCount > 0 ||
    pendingApprovalsTotal > 0 ||
    input.pendingHelperRequests > 0 ||
    (nearest && nearest.daysLeft <= 7)
  ) {
    calmState = "action_needed";
  } else if (nearest) {
    calmState = "upcoming";
  }

  const hasLinkedMethod = input.linkedProviders.length > 0;
  const securityChecks = [input.emailVerified, input.twoFactorEnabled, hasLinkedMethod];
  const security: ProfileSecuritySummary = {
    emailVerified: input.emailVerified,
    twoFactorEnabled: input.twoFactorEnabled,
    hasLinkedMethod,
    completed: securityChecks.filter(Boolean).length,
    total: securityChecks.length,
  };

  let helperSummary: HelperProfileSummary | null = null;
  if (input.helper) {
    const checkedCredentials = input.helper.credentials.filter((c) => c.badge === "checked").length;
    const statedCredentials = input.helper.credentials.filter((c) => c.badge === "stated").length;
    helperSummary = {
      id: input.helper.id,
      name: input.helper.name,
      status: input.helper.status,
      kind: input.helper.kind,
      checkedCredentials,
      statedCredentials,
      pendingRequests: input.pendingHelperRequests,
    };
  }

  return {
    initials: initialsOf(input.name, input.email),
    openMattersCount,
    helperMattersCount,
    pendingApprovalsTotal,
    overdueCount,
    upcomingDeadlines,
    calmState,
    security,
    helper: helperSummary,
  };
}
