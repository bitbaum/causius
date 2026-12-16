import { describe, expect, it } from "vitest";
import { daysBetween, initialsOf, summarizeUserProfile } from "./account-profile";
import type { OwnHelper } from "./helpers/store";
import type { MatterSummary } from "./matters/store";

const BASE_MATTER: MatterSummary = {
  id: "11111111-1111-4111-8111-111111111111",
  title: "Rent increase notice",
  area: "tenancy",
  jurisdiction: "CH-ZH",
  status: "open",
  role: "owner",
  nextDue: null,
  pendingApprovals: 0,
  updatedAt: "2026-12-08T10:00:00Z",
};

describe("account profile summary", () => {
  it("computes initials cleanly from name or email", () => {
    expect(initialsOf("Ada Lovelace", null)).toBe("AL");
    expect(initialsOf("Georgie", null)).toBe("GE");
    expect(initialsOf("", "ada@example.org")).toBe("AD");
    expect(initialsOf("", null)).toBe("CA");
  });

  it("reports all_clear when no open deadlines or approvals exist", () => {
    const summary = summarizeUserProfile({
      name: "Ada Lovelace",
      email: "ada@example.org",
      emailVerified: true,
      twoFactorEnabled: true,
      linkedProviders: ["credential"],
      matters: [BASE_MATTER],
      helper: null,
      pendingHelperRequests: 0,
      today: "2026-12-09",
    });

    expect(summary.calmState).toBe("all_clear");
    expect(summary.openMattersCount).toBe(1);
    expect(summary.security.completed).toBe(3);
    expect(summary.upcomingDeadlines).toEqual([]);
  });

  it("sorts upcoming deadlines and flags action_needed within 7 days or with approvals", () => {
    const summary = summarizeUserProfile({
      name: "Ada",
      email: "ada@example.org",
      emailVerified: true,
      twoFactorEnabled: false,
      linkedProviders: ["credential"],
      matters: [
        {
          ...BASE_MATTER,
          id: "m1",
          title: "Later matter",
          nextDue: { date: "2026-12-30", label: "File tax objection" },
        },
        {
          ...BASE_MATTER,
          id: "m2",
          title: "Urgent matter",
          nextDue: { date: "2026-12-13", label: "Contest rent notice" },
          pendingApprovals: 2,
        },
        {
          ...BASE_MATTER,
          id: "m3",
          title: "Closed matter",
          status: "closed",
          nextDue: { date: "2026-12-10", label: "Ignored closed deadline" },
          pendingApprovals: 5,
        },
      ],
      helper: null,
      pendingHelperRequests: 0,
      today: "2026-12-09",
    });

    expect(summary.calmState).toBe("action_needed");
    expect(summary.openMattersCount).toBe(2);
    expect(summary.pendingApprovalsTotal).toBe(2);
    expect(summary.upcomingDeadlines.map((d) => d.matterId)).toEqual(["m2", "m1"]);
    expect(summary.upcomingDeadlines[0]?.daysLeft).toBe(4);
    expect(summary.security.completed).toBe(2);
  });

  it("summarises helper credentials and flags pending requests", () => {
    const helper: OwnHelper = {
      id: "h1",
      kind: "lawyer",
      name: "Kanzlei Beispiel",
      headline: "Commercial & tenancy",
      bio: "",
      jurisdictions: ["CH-ZH"],
      areas: ["tenancy"],
      languages: ["de", "en"],
      serviceUrl: null,
      status: "listed",
      declaredJurisdictions: ["CH-ZH"],
      visible: true,
      waitingFor: null,
      attestations: [],
      credentials: [
        {
          id: "c1",
          kind: "bar_admission",
          jurisdiction: "CH-ZH",
          status: "verified",
          badge: "checked",
          reviewNote: null,
          submittedAt: "2026-12-01T00:00:00Z",
          expiresAt: null,
        },
        {
          id: "c2",
          kind: "law_degree",
          jurisdiction: "CH",
          status: "pending",
          badge: "stated",
          reviewNote: null,
          submittedAt: "2026-12-01T00:00:00Z",
          expiresAt: null,
        },
      ],
    };

    const summary = summarizeUserProfile({
      name: "Ada",
      email: "ada@example.org",
      emailVerified: true,
      twoFactorEnabled: false,
      linkedProviders: ["credential"],
      matters: [{ ...BASE_MATTER, role: "helper" }],
      helper,
      pendingHelperRequests: 1,
      today: "2026-12-09",
    });

    expect(summary.calmState).toBe("action_needed");
    expect(summary.helperMattersCount).toBe(1);
    expect(summary.helper?.checkedCredentials).toBe(1);
    expect(summary.helper?.statedCredentials).toBe(1);
    expect(summary.helper?.pendingRequests).toBe(1);
    expect(daysBetween("2026-12-09", "2026-12-19")).toBe(10);
  });
});
