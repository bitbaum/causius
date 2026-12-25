export const ROOM_RIGHTS = {
  client: { read: true, write: true, invite: true, approve: true },
  counsel: { read: true, write: true, invite: false, approve: false },
  advisor: { read: true, write: true, invite: false, approve: false },
  observer: { read: true, write: false, invite: false, approve: false },
} as const;

export type RoomRole = keyof typeof ROOM_RIGHTS;
export type InvitedRole = Exclude<RoomRole, "client">;

export function caseSpaceEnabled(): boolean {
  return process.env.CAUSIUS_CASE_SPACE === "1";
}
