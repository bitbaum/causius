/**
 * The offline worker: the four pages and the files they need, kept on the
 * device, so the card still opens with no signal. It reports nothing anywhere.
 */
export const SW_PATH = "/police-sw.js";

export const PRECACHE = ["/en/stopped", "/de/stopped", "/en/rights", "/de/rights"];

/** `version` names the cache: a new release or new text replaces the old copy. */
export function serviceWorkerSource(version: string): string {
  return `const PREFIX = "police-contact-";
const CACHE = PREFIX + ${JSON.stringify(version)};
const PAGES = ${JSON.stringify(PRECACHE)};
const ASSET = /\\/_next\\/static\\/[^"'\\\\\\s<>)]+/g;

self.addEventListener("install", (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    const assets = new Set();
    for (const page of PAGES) {
      // Without cookies: the kept copy is the signed-out page.
      const response = await fetch(new Request(page, { credentials: "omit" }));
      if (!response.ok) throw new Error("page unavailable");
      const html = await response.clone().text();
      await cache.put(page, response);
      for (const asset of html.match(ASSET) || []) assets.add(asset);
    }
    await Promise.all([...assets].map(async (asset) => {
      const response = await fetch(asset);
      if (response.ok) await cache.put(asset, response);
    }));
    await self.skipWaiting();
  })());
});

self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    for (const name of await caches.keys()) {
      if (name.startsWith(PREFIX) && name !== CACHE) await caches.delete(name);
    }
    await self.clients.claim();
  })());
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  const page = request.mode === "navigate" && PAGES.includes(url.pathname);
  if (!page && !url.pathname.startsWith("/_next/static/")) return;
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const kept = await cache.match(page ? url.pathname : request);
    if (kept) return kept;
    const response = await fetch(request);
    if (!page && response.ok) await cache.put(request, response.clone());
    return response;
  })());
});
`;
}
