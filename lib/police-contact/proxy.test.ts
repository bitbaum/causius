import { NextRequest } from "next/server";
import { describe, expect, it } from "vitest";
import proxy from "../../proxy";

/** A German address read by an English browser: the case in which the language choice is remembered. */
const visit = (path: string) =>
  proxy(new NextRequest(`https://causius.test${path}`, { headers: { "accept-language": "en" } }));

describe("police-contact pages set no cookie", () => {
  it("elsewhere the language is remembered, so the case below is a real one", () => {
    expect(visit("/de/security").headers.get("set-cookie")).toContain("NEXT_LOCALE");
  });

  it.each(["/de/stopped", "/de/stopped?step=held", "/de/rights"])("%s", (path) => {
    const response = visit(path);
    expect(response.headers.get("set-cookie")).toBeNull();
    expect(response.headers.get("x-middleware-set-cookie")).toBeNull();
    expect(response.headers.get("Content-Security-Policy")).toContain("worker-src 'self'");
  });
});
