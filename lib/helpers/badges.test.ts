import { describe, expect, it } from "vitest";
import { CREDENTIAL_KINDS } from "../professions";
import { badgeOf, kindLabel, mayRepresent, representsIn, type BadgeInput } from "./badges";

const NOW = new Date("2026-12-06T12:00:00Z");
const LATER = new Date("2027-12-06T12:00:00Z");
const EARLIER = new Date("2026-12-01T12:00:00Z");

const bar = (over: Partial<BadgeInput> = {}): BadgeInput => ({ kind: "bar_admission", status: "pending", ...over });

describe("which badge a credential shows", () => {
  it("is checked only for a bar admission with a completed, current attestation", () => {
    expect(badgeOf(bar({ status: "verified", token: "t", expiresAt: LATER }), NOW)).toBe("checked");
  });

  it("is stated while the register check has not completed", () => {
    expect(badgeOf(bar(), NOW)).toBe("stated");
    // A token on a credential nobody verified earns nothing.
    expect(badgeOf(bar({ token: "t", expiresAt: LATER }), NOW)).toBe("stated");
  });

  it("is never checked without the attestation: no token, no expiry, or expired", () => {
    expect(badgeOf(bar({ status: "verified", token: null, expiresAt: LATER }), NOW)).toBe("stated");
    expect(badgeOf(bar({ status: "verified", token: "", expiresAt: LATER }), NOW)).toBe("stated");
    expect(badgeOf(bar({ status: "verified", token: "t", expiresAt: null }), NOW)).toBe("stated");
    expect(badgeOf(bar({ status: "verified", token: "t", expiresAt: EARLIER }), NOW)).toBe("stated");
    expect(badgeOf(bar({ status: "verified", token: "t", expiresAt: "not a date" }), NOW)).toBe("stated");
  });

  it("is never checked for a kind there is no register check for, whatever the row says", () => {
    for (const kind of CREDENTIAL_KINDS.filter((k) => k !== "bar_admission")) {
      expect(badgeOf({ kind, status: "pending" }, NOW)).toBe("stated");
      expect(badgeOf({ kind, status: "verified", token: "t", expiresAt: LATER }, NOW)).toBe("stated");
    }
  });

  it("shows nothing for a credential a reviewer could not confirm, or a withdrawn one", () => {
    expect(badgeOf(bar({ status: "rejected" }), NOW)).toBeNull();
    expect(badgeOf(bar({ status: "revoked", token: "t", expiresAt: LATER }), NOW)).toBeNull();
  });
});

describe("court representation", () => {
  const checked = { kind: "bar_admission" as const, jurisdiction: "CH-ZH", badge: "checked" as const };
  const stated = { kind: "bar_admission" as const, jurisdiction: "CH-BE", badge: "stated" as const };
  const degree = { kind: "law_degree" as const, jurisdiction: "CH", badge: "stated" as const };

  it("is offered only with a bar admission checked against the register", () => {
    expect(mayRepresent({ credentials: [checked] })).toBe(true);
    expect(mayRepresent({ credentials: [stated, degree] })).toBe(false);
    expect(mayRepresent({ credentials: [] })).toBe(false);
  });

  it("names only the places that are checked", () => {
    expect(representsIn({ credentials: [checked, stated, degree] })).toEqual(["CH-ZH"]);
  });
});

describe("what a provider is called", () => {
  it("never calls a lawyer checked without a checked admission", () => {
    expect(kindLabel("lawyer", { credentials: [] })).toBe("lawyerStated");
    expect(kindLabel("lawyer", { credentials: [{ kind: "bar_admission", jurisdiction: "CH", badge: "stated" }] })).toBe("lawyerStated");
    expect(kindLabel("lawyer", { credentials: [{ kind: "bar_admission", jurisdiction: "CH", badge: "checked" }] })).toBe("lawyerChecked");
  });

  it("leaves the other kinds as they are", () => {
    expect(kindLabel("assistant", { credentials: [{ kind: "bar_admission", jurisdiction: "CH", badge: "checked" }] })).toBe("assistant");
    expect(kindLabel("advisor", { credentials: [] })).toBe("advisor");
    expect(kindLabel("mediator", { credentials: [] })).toBe("mediator");
    expect(kindLabel("firm", { credentials: [] })).toBe("firm");
    expect(kindLabel("ai", { credentials: [] })).toBe("ai");
  });
});
