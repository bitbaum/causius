/**
 * The jurisdiction picker's behaviour, apart from React so it can be tested.
 *
 * The select used to be controlled by the saved value: a pick awaited the PATCH
 * and a full reload before the value changed, so React snapped the select back
 * and the first pick looked ignored. Now the pick shows at once; the save runs
 * with the field disabled and "Saving…" announced; a failure puts the old value
 * back and says so; the matter is refreshed in the background.
 */

export interface PickState {
  value: string;
  saving: boolean;
  error: string | null;
}

export async function patchJurisdiction(
  url: string,
  value: string,
  fetchImpl: typeof fetch = fetch,
): Promise<{ ok: true } | { ok: false; error: string }> {
  try {
    const r = await fetchImpl(url, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ jurisdiction: value || null }),
    });
    if (r.ok) return { ok: true };
    const body = (await r.json().catch(() => ({}))) as { error?: string };
    return { ok: false, error: body.error ?? String(r.status) };
  } catch {
    return { ok: false, error: "offline" };
  }
}

/**
 * One pick. `set` receives every state in order: the optimistic one first, the
 * settled one last. `refresh` runs in the background after a save and is not
 * awaited by the caller's UI.
 */
export async function pickJurisdiction(opts: {
  previous: string;
  value: string;
  save: (value: string) => Promise<{ ok: true } | { ok: false; error: string }>;
  set: (state: PickState) => void;
  refresh: () => Promise<void>;
}): Promise<void> {
  opts.set({ value: opts.value, saving: true, error: null });
  const result = await opts.save(opts.value);
  if (!result.ok) {
    opts.set({ value: opts.previous, saving: false, error: result.error });
    return;
  }
  opts.set({ value: opts.value, saving: false, error: null });
  await opts.refresh();
}
