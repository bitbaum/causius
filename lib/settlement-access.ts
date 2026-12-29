import { API } from "./routes";
import type { RoomView } from "./settlement-rooms";

/**
 * How a browser gets into a settlement room from the link it was opened with.
 *
 * `#token=` is a party's own key. `#invite=` is Party B's invite, which works
 * once: opening it claims a key for this browser, and the invite is dead. The
 * claimed key is kept here, so that opening the invite again from the same
 * mail, on the same device, still leads into the room.
 */
export type RoomAccessError = "missing" | "not_found" | "invite_used" | "not_configured" | "rate_limited" | "offline";

export type RoomAccess =
  | { ok: true; room: RoomView; token: string; claimed: boolean }
  | { ok: false; error: RoomAccessError };

export type KeyStore = Pick<Storage, "getItem" | "setItem">;

const storageKey = (roomId: string) => `causius.settlement-room.${roomId}.v1`;

export function readRoomHash(hash: string): { token: string; invite: string } {
  const params = new URLSearchParams(hash.replace(/^#/, ""));
  return { token: params.get("token")?.trim() ?? "", invite: params.get("invite")?.trim() ?? "" };
}

type Reply = { room?: RoomView; partyBToken?: string; error?: string };

async function ask(url: string, key: string, method: "GET" | "POST", fetchImpl: typeof fetch) {
  try {
    const res = await fetchImpl(url, { method, headers: { "X-Settlement-Token": key }, cache: "no-store" });
    const data = (await res.json().catch(() => ({}))) as Reply;
    if (res.ok && data.room) return { data, room: data.room, error: null };
    const error: RoomAccessError =
      data.error === "not_configured" || data.error === "rate_limited"
        ? data.error
        : res.status === 404
          ? "not_found"
          : "offline";
    return { data, room: null, error };
  } catch {
    return { data: null, room: null, error: "offline" as const };
  }
}

export async function readRoom(
  roomId: string,
  token: string,
  fetchImpl: typeof fetch = fetch,
): Promise<RoomAccess> {
  if (!token) return { ok: false, error: "missing" };
  const reply = await ask(API.settlementRoom(roomId), token, "GET", fetchImpl);
  return reply.room
    ? { ok: true, room: reply.room, token, claimed: false }
    : { ok: false, error: reply.error };
}

async function open(roomId: string, hash: string, store: KeyStore | null, fetchImpl: typeof fetch): Promise<RoomAccess> {
  const { token, invite } = readRoomHash(hash);
  let kept = "";
  try {
    kept = store?.getItem(storageKey(roomId)) ?? "";
  } catch {
    // Storage blocked: the link in the address bar still carries the key.
  }
  if (!token && !invite) return { ok: false, error: "missing" };

  for (const key of new Set([token, kept].filter(Boolean))) {
    const read = await readRoom(roomId, key, fetchImpl);
    // Only a key that does not fit is worth a next try; a failed request is not.
    if (read.ok || read.error !== "not_found") return read;
  }

  // Rooms made before invites sent Party B a `#token=` link; it claims the same way.
  const reply = await ask(API.settlementRoomClaim(roomId), invite || token, "POST", fetchImpl);
  if (!reply.room || !reply.data?.partyBToken) {
    const error = reply.error ?? "offline";
    return { ok: false, error: error === "not_found" && invite ? "invite_used" : error };
  }
  try {
    store?.setItem(storageKey(roomId), reply.data.partyBToken);
  } catch {
    // As above.
  }
  return { ok: true, room: reply.room, token: reply.data.partyBToken, claimed: true };
}

/** An invite can be claimed once, so two callers in one page (React mounts twice in development) share one try. */
const opening = new Map<string, Promise<RoomAccess>>();

export function openRoom(
  roomId: string,
  hash: string,
  store: KeyStore | null,
  fetchImpl: typeof fetch = fetch,
): Promise<RoomAccess> {
  const id = `${roomId}${hash}`;
  const running = opening.get(id);
  if (running) return running;
  const started = open(roomId, hash, store, fetchImpl).finally(() => opening.delete(id));
  opening.set(id, started);
  return started;
}
