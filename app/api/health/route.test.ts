import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { forgetReleaseCommit } from "@/lib/release";

vi.mock("@/lib/search-health", () => ({ searchBackend: async () => "ok" }));

afterEach(() => {
  vi.restoreAllMocks();
  forgetReleaseCommit();
});

describe("GET /api/health", () => {
  it("reports the release commit from fleet-release.json", async () => {
    const root = mkdtempSync(join(tmpdir(), "health-"));
    mkdirSync(join(root, "public", ".well-known"), { recursive: true });
    writeFileSync(join(root, "public", ".well-known", "fleet-release.json"), JSON.stringify({ commit: "9d216ed0123456789abc" }));
    vi.spyOn(process, "cwd").mockReturnValue(root);
    const { GET } = await import("./route");
    const body = await (await GET()).json();
    expect(body).toMatchObject({ ok: true, search_backend: "ok", commit: "9d216ed01234" });
  });

  it("leaves the field out, and stays healthy, when the file is absent", async () => {
    vi.spyOn(process, "cwd").mockReturnValue(mkdtempSync(join(tmpdir(), "health-none-")));
    const { GET } = await import("./route");
    const res = await GET();
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.ok).toBe(true);
    expect(body).not.toHaveProperty("commit");
  });
});
