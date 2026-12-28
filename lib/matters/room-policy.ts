import type { Role } from "./store";

/** `hide`: may keep one entry of the contact timeline from the client, with a reason the client reads. */
export const ROOM_RIGHTS = {
  client: { read: true, write: true, invite: true, approve: true, hide: false },
  counsel: { read: true, write: true, invite: false, approve: false, hide: true },
  advisor: { read: true, write: true, invite: false, approve: false, hide: false },
  observer: { read: true, write: false, invite: false, approve: false, hide: false },
} as const;

export const CONTACT_KINDS = ["letter", "email", "call", "meeting", "filing", "other"] as const;

export type RoomRole = keyof typeof ROOM_RIGHTS;
export type InvitedRole = Exclude<RoomRole, "client">;

export function asRoomRole(role: Role): RoomRole {
  return role === "owner" ? "client" : role === "helper" ? "advisor" : role;
}

export function caseSpaceEnabled(): boolean {
  return process.env.CAUSIUS_CASE_SPACE === "1";
}
