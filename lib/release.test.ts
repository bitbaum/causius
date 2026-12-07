import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { beforeEach, describe, expect, it } from "vitest";
import { forgetReleaseCommit, releaseCommit } from "./release";

beforeEach(forgetReleaseCommit);

const fixture = (content: string) => {
  const file = join(mkdtempSync(join(tmpdir(), "release-")), "fleet-release.json");
  writeFileSync(file, content);
  return file;
};

describe("release commit", () => {
  it("is the first 12 characters of the file's commit", () => {
    expect(releaseCommit(fixture(JSON.stringify({ commit: "9D216ED0123456789abcdef0123456789abcdef0", other: 1 })))).toBe("9d216ed01234".toLowerCase());
  });

  it("is null when the file is absent, unreadable or has no commit", () => {
    expect(releaseCommit(join(tmpdir(), "does-not-exist", "fleet-release.json"))).toBeNull();
    expect(releaseCommit(fixture("not json"))).toBeNull();
    expect(releaseCommit(fixture("{}"))).toBeNull();
    expect(releaseCommit(fixture(JSON.stringify({ commit: "has spaces; rm -rf" })))).toBeNull();
  });

  it("reads the file once", () => {
    const file = fixture(JSON.stringify({ commit: "aaaaaaaaaaaaaaaa" }));
    expect(releaseCommit(file)).toBe("aaaaaaaaaaaa");
    writeFileSync(file, JSON.stringify({ commit: "bbbbbbbbbbbbbbbb" }));
    expect(releaseCommit(file)).toBe("aaaaaaaaaaaa");
  });
});
