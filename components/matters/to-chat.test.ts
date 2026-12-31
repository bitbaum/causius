import { describe, expect, it } from "vitest";
import type { MatterEvent, MatterView } from "@/lib/matters/store";
import { toChat } from "./to-chat";

const t = (key: string) => key;
const matter = { participants: [] } as unknown as MatterView;
const answer = (text: string): MatterEvent => ({ id: 1, at: "2026-12-07T10:00:00Z", kind: "message", actor: "agent", role: "assistant", text });

describe("toChat", () => {
  it("strips tool-call markup from an answer stored before the guard", () => {
    const live = `Let me check.\n\n[tool search_law] <parameter=terms> ["Mietvertrag"] </parameter> </function> </tool_call>`;
    const [msg] = toChat([answer(live)], t, matter, "me");
    expect(msg!.content).toBe("Let me check.");
  });
});

describe("toChat and old fenced letters (round 3, item 4)", () => {
  it("renders a stored fenced prose answer without a code block", () => {
    const body = "Dear Sir or Madam,\n\nI was charged twice for the November subscription and ask you to refund the second payment. Thank you for your help, and I am happy to discuss it by phone at any time.\n\nKind regards";
    const [msg] = toChat([answer("Here is the letter:\n\n```\n" + body + "\n```")], t, matter, "me");
    expect(msg!.content).not.toContain("```");
    expect(msg!.content).toContain("> Dear Sir or Madam,");
  });
});

describe("toChat is the last guard (QA, 31 Dec 2026)", () => {
  const id = "edff969a-c3d9-4c62-80ed-6569785009a5";
  const withDraft = { participants: [], documents: [{ id, name: "Reply to Muster" }] } as unknown as MatterView;
  it("shows an old answer without its id and with its raw suggestions as replies", () => {
    const [msg] = toChat([answer(`The draft (id ${id.replaceAll("-", "\u2011")}) is ready.\n\n["Send it"]\n["Not now"]`)], t, withDraft, "me");
    expect(msg!.content).toBe("The draft (“Reply to Muster”) is ready.");
    expect(msg!.replies).toEqual(["Send it", "Not now"]);
  });
  it("keeps the replies stored with the answer, and the person's own message as written", () => {
    const stored = { ...answer("Ready."), replies: ["Yes"] } as MatterEvent;
    expect(toChat([stored], t, withDraft, "me")[0]!.replies).toEqual(["Yes"]);
    const mine = { ...answer('My list:\n["a", "b"]'), role: "user", actor: "me" } as MatterEvent;
    expect(toChat([mine], t, withDraft, "me")[0]!.content).toBe('My list:\n["a", "b"]');
  });
});
