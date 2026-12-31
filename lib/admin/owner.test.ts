import { describe, expect, it } from "vitest";
import { isOwner } from "./owner";

const user = (over = {}) => ({ id: "u1", email: "owner@example.org", emailVerified: true, role: "customer", ...over });

describe("who the back office opens for", () => {
  it("without a named owner: the admin role, and nobody else", () => {
    expect(isOwner(user({ role: "admin" }), {})).toBe(true);
    for (const role of ["customer", "helper", "professional", "staff", undefined]) expect(isOwner(user({ role }), {})).toBe(false);
    expect(isOwner(null, {})).toBe(false);
  });

  it("with a named owner: that account, and no other admin", () => {
    expect(isOwner(user(), { OWNER_ACTOR_IDS: "u1" })).toBe(true);
    expect(isOwner(user({ id: "u2", role: "admin" }), { OWNER_ACTOR_IDS: "u1" })).toBe(false);
    expect(isOwner(user(), { OWNER_EMAILS: "Owner@example.org" })).toBe(true);
    expect(isOwner(user({ emailVerified: false, role: "admin" }), { OWNER_EMAILS: "owner@example.org" })).toBe(false);
  });
});
