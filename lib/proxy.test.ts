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
