import { describe, expect, it } from "vitest";
import type { MessageEvent } from "./store";
import { forModel, letterBlocks, toneFiltered } from "./history";

const LETTER = "Dear Google Cloud Billing Support,\n\nPlease refund USD 640.17.\n\nIf I do not hear back by that date, I will consider whether further action - such as consumer-protection avenues - is warranted.\n\nKind regards,\n[NAME]";
const msg = (role: "user" | "assistant", text: string, at = "2026-12-06T09:00:00Z"): MessageEvent => ({ id: 1, at, kind: "message", actor: role === "user" ? "me" : "agent", role, text });

describe("letter blocks", () => {
  it("finds a salutation..closing span, a fenced prose block and a quoted letter", () => {
    expect(letterBlocks(`Here is the letter:\n\n${LETTER}\n\nSend it today.`)).toHaveLength(1);
    expect(letterBlocks("```\n" + "This is a long letter body in prose. ".repeat(10) + "\n```")).toHaveLength(1);
    expect(letterBlocks(LETTER.split("\n").map((l) => `> ${l}`).join("\n"))).toHaveLength(1);
    expect(letterBlocks("A plain answer. With two sentences.")).toEqual([]);
  });
});

describe("forModel", () => {
  it("replaces a letter in an earlier assistant answer, never in the person's own message", () => {
    const out = forModel([msg("user", "Please write to them."), msg("assistant", `Here is a draft:\n\n${LETTER}\n\nTell me if it works.`)], { currentDraft: "Refund request" });
    expect(out[1]!.content).toContain("[earlier draft omitted; the current version is “Refund request” in Documents]");
    expect(out[1]!.content).not.toContain("further action");
    expect(out[1]!.content).toContain("Tell me if it works.");
    expect(out[0]!.role).toBe("user");
  });
});

describe("toneFiltered", () => {
  it("removes each sentence the tone check flags", () => {
    const out = toneFiltered(LETTER);
    expect(out).toContain("[sentence removed: tone]");
    expect(out).not.toContain("consumer-protection");
    expect(out).toContain("Please refund USD 640.17.");
  });
});

describe("history dates (round 3, item 3)", () => {
  it("prefixes each message with the Zurich day it was written", () => {
    const out = forModel([msg("user", "Today is Sunday.", "2026-12-06T09:00:00Z"), msg("assistant", "Noted.", "2026-12-06T23:30:00Z")]);
    expect(out[0]!.content).toBe("[written Sunday 2026-12-06] Today is Sunday.");
    expect(out[1]!.content).toBe("[written Monday 2026-12-07] Noted.");
  });
});
