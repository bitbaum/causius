import { NextRequest } from "next/server";
import { describe, expect, it } from "vitest";
import proxy from "../proxy";

describe("the proxy keeps the language a URL names (round 3, item 16)", () => {
  it.each(["", "NEXT_LOCALE=en"])("serves /de/matters/<id> in German, cookie %j", (cookie) => {
    const res = proxy(new NextRequest("https://causius.orangecat.ch/de/matters/0b5c2c3e", { headers: cookie ? { cookie } : {} }));
    expect(res.headers.get("location")).toBeNull();
    expect(res.status).toBe(200);
  });
});

describe("switching language keeps the new language (round 4, item 14)", () => {
  it("serves /de/matters/<id> after a click on DE from /en/, with the old cookie and Referer, and remembers German", () => {
    const res = proxy(
      new NextRequest("https://causius.orangecat.ch/de/matters/0b5c2c3e", {
        headers: { cookie: "NEXT_LOCALE=en", referer: "https://causius.orangecat.ch/en/matters/0b5c2c3e" },
      }),
    );
    expect(res.headers.get("location")).toBeNull();
    expect(res.status).toBe(200);
    expect(res.headers.get("set-cookie") ?? "").toMatch(/NEXT_LOCALE=de/);
  });
  it("leaves the cookie alone when it already names the page's language", () => {
    const res = proxy(new NextRequest("https://causius.orangecat.ch/fr/matters/0b5c2c3e", { headers: { cookie: "NEXT_LOCALE=fr" } }));
    expect(res.headers.get("set-cookie") ?? "").not.toMatch(/NEXT_LOCALE=(?!fr)/);
  });
});
