import { describe, expect, it } from "vitest";
import { samePurpose } from "./draft-match";

const letter = (title: string, body: string, to = "company") => ({ title, body, to });

describe("same purpose", () => {
  it("matches overlapping titles", () => {
    expect(samePurpose(letter("Refund request for invoice", "x"), letter("Request for refund of invoice", "y"))).toBe(true);
  });

  it("matches overlapping bodies under different titles", () => {
    const body = "Dear Sir or Madam, I was charged twice for the November subscription and ask you to refund the second payment. Thank you for your help.";
    expect(samePurpose(letter("Letter", body), letter("Refund", `${body} Kind regards`))).toBe(true);
  });

  it("matches a shared reference number", () => {
    expect(samePurpose(letter("Billing question", "About case 4455667 please call."), letter("Reminder", "Re #4455667: any news?"))).toBe(true);
  });

  it("keeps two different purposes apart", () => {
    expect(samePurpose(letter("Refund request", "Please refund the second charge."), letter("Change of address", "I moved to a new flat on 1 January."))).toBe(false);
  });

  it("keeps a different addressee apart, even for the same case number", () => {
    expect(samePurpose(letter("Complaint", "Case 4455667", "authority"), letter("Complaint", "Case 4455667", "company"))).toBe(false);
  });
});
