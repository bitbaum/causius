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
