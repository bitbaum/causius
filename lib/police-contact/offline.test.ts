import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";
import { contentSecurityPolicy } from "../security";
import { PRECACHE, serviceWorkerSource } from "./offline";

const ORIGIN = "https://causius.test";

/** A worker scope small enough to run the real source in. */
function worker(version = "v1") {
  const stores = new Map<string, Map<string, Response>>();
  const key = (r: Request | string) => new URL(typeof r === "string" ? r : r.url, ORIGIN).href;
  const open = async (name: string) => {
    const store = stores.get(name) ?? new Map<string, Response>();
    stores.set(name, store);
    return {
      put: async (r: Request | string, res: Response) => void store.set(key(r), res),
      match: async (r: Request | string, o?: { ignoreSearch?: boolean }) =>
        store.get(o?.ignoreSearch ? key(r).split("?")[0]! : key(r))?.clone(),
    };
  };
  const caches = { open, keys: async () => [...stores.keys()], delete: async (name: string) => stores.delete(name) };
  const network = vi.fn(async (input: Request | string) => {
    const url = new URL(key(input));
    return new Response(url.pathname.startsWith("/_next/") ? "asset" : `<script src="/_next/static/chunks/${url.pathname.slice(1).replace("/", "-")}.js"></script>`);
  });
  const handlers: Record<string, (event: unknown) => void> = {};
  const self = {
    location: { origin: ORIGIN },
    addEventListener: (type: string, handler: (event: unknown) => void) => void (handlers[type] = handler),
    skipWaiting: async () => {},
    clients: { claim: async () => {} },
  };
  new Function("self", "caches", "fetch", "Request", serviceWorkerSource(version))(self, caches, network, class extends Request {
    constructor(input: string | Request, init?: RequestInit) {
      super(typeof input === "string" ? new URL(input, ORIGIN) : input, init);
    }
  });
  const lifecycle = async (type: "install" | "activate") => {
    let done: Promise<unknown> = Promise.resolve();
    handlers[type]!({ waitUntil: (p: Promise<unknown>) => (done = p) });
    await done;
  };
  const request = async (path: string, init: { mode?: string; method?: string } = {}) => {
    let answered: Promise<Response> | undefined;
    handlers.fetch!({
      request: { url: new URL(path, ORIGIN).href, method: init.method ?? "GET", mode: init.mode ?? "navigate" },
      respondWith: (p: Promise<Response>) => (answered = p),
    });
    return answered && (await answered);
  };
  return { stores, network, lifecycle, request };
}

describe("offline", () => {
  it("precaches exactly the four pages", () => {
    expect(PRECACHE).toEqual(["/en/stopped", "/de/stopped", "/en/rights", "/de/rights"]);
  });

  it("keeps the pages and their assets at install, without the visitor's cookies", async () => {
    const w = worker();
    await w.lifecycle("install");
    const fetched = w.network.mock.calls.map(([r]) => r as Request);
    for (const request of fetched.slice(0, 4)) expect(request.credentials).toBe("omit");
    expect([...w.stores.values()].flatMap((s) => [...s.keys()]).map((u) => new URL(u).pathname).sort()).toEqual(
      [...PRECACHE, ...PRECACHE.map((p) => `/_next/static/chunks/${p.slice(1).replace("/", "-")}.js`)].sort(),
    );
  });

  it("answers the four pages, any step, and static assets from the cache", async () => {
    const w = worker();
    await w.lifecycle("install");
    w.network.mockClear();
    expect(await (await w.request("/en/stopped?step=held"))!.text()).toContain("en-stopped.js");
    expect(await (await w.request("/de/rights"))!.text()).toContain("de-rights.js");
    expect(w.network).not.toHaveBeenCalled();
    await w.request("/_next/static/css/a.css", { mode: "no-cors" });
    await w.request("/_next/static/css/a.css", { mode: "no-cors" });
    expect(w.network).toHaveBeenCalledTimes(1);
  });

  it("leaves everything else alone", async () => {
    const w = worker();
    await w.lifecycle("install");
    for (const [path, init] of [
      ["/en", {}],
      ["/en/cases/new", {}],
      ["/fr/stopped", {}],
      ["/api/health", { mode: "cors" }],
      // A client-side navigation asks the same address for data, not the document.
      ["/en/stopped?_rsc=1", { mode: "cors" }],
      ["/en/stopped", { method: "POST" }],
      ["https://solon.orangecat.ch/_next/static/x.js", { mode: "no-cors" }],
    ] as const) {
      expect(await w.request(path, init)).toBeUndefined();
    }
  });

  it("drops the previous release's cache", async () => {
    const w = worker("v2");
    w.stores.set("police-contact-v1", new Map());
    w.stores.set("someone-else", new Map());
    await w.lifecycle("install");
    await w.lifecycle("activate");
    expect([...w.stores.keys()].sort()).toEqual(["police-contact-v2", "someone-else"]);
  });

  it("is allowed by the content security policy", () => {
    expect(contentSecurityPolicy("n")).toMatch(/worker-src 'self'/);
  });
});

describe("nothing is logged", () => {
  const files = (dir: string): string[] =>
    readdirSync(dir).flatMap((name) => {
      const path = join(dir, name);
      return statSync(path).isDirectory() ? files(path) : /\.test\.ts$/.test(name) ? [] : [path];
    });
  const FORBIDDEN = /console\.|logger|fetch\(["'`]\/api|analytics|gtag|plausible/i;

  it.each(["lib/police-contact", "app/[locale]/stopped", "app/[locale]/rights", "app/police-sw.js"])("%s", (dir) => {
    for (const file of files(dir)) expect(readFileSync(file, "utf8"), file).not.toMatch(FORBIDDEN);
    expect(serviceWorkerSource("x")).not.toMatch(FORBIDDEN);
  });

  it.each(["proxy.ts", "instrumentation.ts"])("%s writes no page path anywhere", (file) => {
    expect(readFileSync(file, "utf8")).not.toMatch(/console\.|logger|process\.std(out|err)/);
  });

  it("keeps the feedback widget, the one third party, off these pages", async () => {
    const { widgetAllowed } = await import("./widget");
    for (const path of ["/en/stopped", "/de/rights", "/en/stopped/"]) expect(widgetAllowed(path)).toBe(false);
    for (const path of ["/en", "/de/cases/new", "/en/security"]) expect(widgetAllowed(path)).toBe(true);
    expect(readFileSync("app/[locale]/layout.tsx", "utf8")).toContain("<FeedbackWidget");
  });
});
