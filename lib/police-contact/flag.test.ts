import { readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { GET as serviceWorker } from "../../app/police-sw.js/route";
import RightsPage, { generateMetadata as rightsMeta } from "../../app/[locale]/rights/page";
import StoppedPage, { generateMetadata as stoppedMeta } from "../../app/[locale]/stopped/page";
import { policeContactEnabled } from "./flag";
import { PoliceContactLink } from "./HomeLink";

const NOT_FOUND = { digest: expect.stringContaining("404") };
const stopped = (locale: string, step?: string) =>
  StoppedPage({ params: Promise.resolve({ locale }), searchParams: Promise.resolve(step ? { step } : {}) });
const rights = (locale: string) => RightsPage({ params: Promise.resolve({ locale }) });

afterEach(() => vi.unstubAllEnvs());

describe("the police-contact flag", () => {
  it("is on only for the exact value 1", () => {
    expect(policeContactEnabled({})).toBe(false);
    for (const value of ["", "0", "true", "yes"]) expect(policeContactEnabled({ CAUSIUS_POLICE_CONTACT: value })).toBe(false);
    expect(policeContactEnabled({ CAUSIUS_POLICE_CONTACT: "1" })).toBe(true);
  });

  it("is documented, unset, in .env.example", () => {
    expect(readFileSync(".env.example", "utf8")).toMatch(/^CAUSIUS_POLICE_CONTACT=$/m);
  });

  it("off: both pages and the service worker are a 404, and the home link is not drawn", async () => {
    vi.stubEnv("CAUSIUS_POLICE_CONTACT", "");
    for (const locale of ["en", "de"]) {
      await expect(stopped(locale)).rejects.toMatchObject(NOT_FOUND);
      await expect(rights(locale)).rejects.toMatchObject(NOT_FOUND);
    }
    expect((await serviceWorker()).status).toBe(404);
    expect(renderToStaticMarkup(createElement(PoliceContactLink, { locale: "en" }))).toBe("");
  });

  it("on: en and de render, the worker is served, the home link goes to /stopped", async () => {
    vi.stubEnv("CAUSIUS_POLICE_CONTACT", "1");
    for (const locale of ["en", "de"]) {
      expect(renderToStaticMarkup(await stopped(locale))).toContain("<button");
      expect(renderToStaticMarkup(await rights(locale))).toContain("<ol");
    }
    const worker = await serviceWorker();
    expect(worker.status).toBe(200);
    expect(worker.headers.get("content-type")).toContain("javascript");
    const link = renderToStaticMarkup(createElement(PoliceContactLink, { locale: "de" }));
    expect(link).toContain('href="/de/stopped"');
    expect(link).toContain("Polizeikontakt");
    expect(readFileSync("app/[locale]/page.tsx", "utf8")).toContain("<PoliceContactLink");
  });

  it.each(["fr", "it", "xx"])("%s has no page yet", async (locale) => {
    vi.stubEnv("CAUSIUS_POLICE_CONTACT", "1");
    await expect(stopped(locale)).rejects.toMatchObject(NOT_FOUND);
    await expect(rights(locale)).rejects.toMatchObject(NOT_FOUND);
    expect(renderToStaticMarkup(createElement(PoliceContactLink, { locale }))).toBe("");
  });

  it("asks search engines to stay away from both pages", async () => {
    for (const meta of [stoppedMeta, rightsMeta]) {
      expect((await meta({ params: Promise.resolve({ locale: "en" }) })).robots).toEqual({ index: false, follow: false });
    }
  });

  it.each(["components/SiteNav.tsx", "components/site/SiteFooter.tsx"])("%s does not link to either page", (file) => {
    expect(readFileSync(file, "utf8")).not.toMatch(/stopped|ROUTES\.rights|["'`]\/rights/);
  });
});
