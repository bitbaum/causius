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
