import { describe, expect, it } from "vitest";
import { parseCase } from "./case";
import {
  countdown,
  countdownTone,
  deadlineIcs,
  locateQuote,
  resolveDeadlineSource,
  splitAtQuote,
  storedKind,
} from "./deadline";
import { findDeadlineRule, isSourcedRule, type DeadlineRule } from "./law/deadline-rules";

const RULE: DeadlineRule = {
  ruleId: "rule-1",
  period: { amount: 30, unit: "day" },
  trigger: "notification",
  sourceUrl: "https://publisher.example/act#art-1",
  contentSha256: "a".repeat(64),
};

describe("which kind a deadline shows", () => {
  it("is the letter when the sentence it was read from exists", () => {
    expect(resolveDeadlineSource({ stored: "letter", quote: " Reply within 10 days. " })).toEqual({
      kind: "letter",
      quote: "Reply within 10 days.",
    });
  });

  it("is the person's own when they set it", () => {
    expect(resolveDeadlineSource({ stored: "user" })).toEqual({ kind: "user" });
    // Even if a quote sits next to it: the person said it is theirs.
    expect(resolveDeadlineSource({ stored: "user", quote: "x y z" })).toEqual({ kind: "user" });
  });

  it("reads an old record with no kind as letter if there is a quote, else user", () => {
    expect(resolveDeadlineSource({ quote: "Within 10 days" })).toEqual({ kind: "letter", quote: "Within 10 days" });
    expect(resolveDeadlineSource({})).toEqual({ kind: "user" });
    expect(resolveDeadlineSource({ quote: "   " })).toEqual({ kind: "user" });
  });

  it("does not claim a letter it cannot show", () => {
    expect(resolveDeadlineSource({ stored: "letter" })).toEqual({ kind: "user" });
  });

  it("stores letter for a quote and user for none", () => {
    expect(storedKind("a sentence")).toBe("letter");
    expect(storedKind(undefined)).toBe("user");
  });
});

describe("the law kind (hard rule)", () => {
  it("is shown only for a rule that carries a source link", () => {
    expect(resolveDeadlineSource({ rule: RULE })).toMatchObject({ kind: "law", ruleId: "rule-1", sourceUrl: RULE.sourceUrl });
    expect(resolveDeadlineSource({ rule: { ...RULE, sourceUrl: "" } })).toEqual({ kind: "user" });
    expect(resolveDeadlineSource({ rule: { ...RULE, sourceUrl: "http://insecure.example" } })).toEqual({ kind: "user" });
    expect(resolveDeadlineSource({ rule: { ...RULE, sourceUrl: "not a url" } })).toEqual({ kind: "user" });
    expect(resolveDeadlineSource({ rule: { ...RULE, contentSha256: "short" } })).toEqual({ kind: "user" });
    expect(isSourcedRule({ ...RULE, sourceUrl: undefined })).toBe(false);
  });

  it("yields to a date read from the letter or set by the person", () => {
    expect(resolveDeadlineSource({ rule: RULE, quote: "Within 10 days" }).kind).toBe("letter");
    expect(resolveDeadlineSource({ rule: RULE, stored: "user" }).kind).toBe("user");
  });

  it("cannot come from a file: a case file claiming the law is read as letter or user", () => {
    const base = { title: "t", deadline: "2026-12-24", deadlineQuote: "Within 10 days" };
    expect(parseCase({ ...base, deadlineSource: "law" })!.deadlineSource).toBe("letter");
    expect(parseCase({ ...base, deadlineQuote: undefined, deadlineSource: "law" })!.deadlineSource).toBe("user");
  });

  it("is never produced today: Solon has no deadline-rule API", async () => {
    await expect(findDeadlineRule({ jurisdiction: "CH", matter: "any", day: "2026-12-02" })).resolves.toBeNull();
  });
});

describe("case files", () => {
  it("fill the kind for older cases and none without a deadline", () => {
    expect(parseCase({ title: "t", deadline: "2026-12-24", deadlineQuote: "q q q" })!.deadlineSource).toBe("letter");
    expect(parseCase({ title: "t", deadline: "2026-12-24" })!.deadlineSource).toBe("user");
    expect(parseCase({ title: "t" })!.deadlineSource).toBeUndefined();
  });
});

describe("countdown", () => {
  it("counts days left", () => {
    expect(countdown("2026-12-12", "2026-12-02")).toEqual({ state: "later", days: 10 });
    expect(countdown("2026-12-03", "2026-12-02")).toEqual({ state: "tomorrow", days: 1 });
    expect(countdown("2026-12-02", "2026-12-02")).toEqual({ state: "today", days: 0 });
  });
  it("is red only when overdue", () => {
    const tones = ["2026-12-12", "2026-12-03", "2026-12-02", "2026-12-01"].map((d) =>
      countdownTone(countdown(d, "2026-12-02")),
    );
    expect(tones).toEqual(["plain", "plain", "plain", "overdue"]);
    expect(countdown("2026-11-30", "2026-12-02")).toEqual({ state: "overdue", days: 2 });
  });
  it("counts across a month and a year end", () => {
    expect(countdown("2027-01-02", "2026-12-30")).toEqual({ state: "later", days: 3 });
  });
});

describe("the sentence in the letter", () => {
  const letter = "Dear X,\nPlease reply\nwithin  30 days of this letter.\nRegards";
  it("finds it across line breaks, spacing, quote marks and case", () => {
    const at = locateQuote(letter, "«Please reply within 30 days of this letter.»")!;
    expect(letter.slice(at.start, at.end)).toBe("Please reply\nwithin  30 days of this letter.");
    expect(locateQuote(letter, "PLEASE REPLY WITHIN 30 DAYS")).not.toBeNull();
  });
  it("tolerates a trailing ellipsis", () => {
    expect(locateQuote(letter, "Please reply within…")).not.toBeNull();
  });
  it("is null when the model paraphrased", () => {
    expect(locateQuote(letter, "You must answer in a month")).toBeNull();
    expect(splitAtQuote(letter, "You must answer in a month")).toEqual({ before: letter, mark: "", after: "" });
    expect(splitAtQuote(letter, undefined).mark).toBe("");
  });
  it("splits in three around the match", () => {
    const parts = splitAtQuote(letter, "within 30 days");
    expect(parts.before + parts.mark + parts.after).toBe(letter);
    expect(parts.mark).toBe("within  30 days");
  });
  it("does not treat the quote as a pattern", () => {
    expect(locateQuote("a (b) c", "(b)")).toEqual({ start: 2, end: 5 });
    expect(locateQuote("abc def", "a.c d")).toBeNull();
  });
});

describe("calendar file", () => {
  const now = new Date("2026-12-02T08:00:00Z");
  const ics = deadlineIcs({ title: "Reply to the landlord, by post; urgent", due: "2026-12-31", now });
  const lines = ics.split("\r\n");

  it("has one all-day event", () => {
    expect(ics.match(/BEGIN:VEVENT/g)).toHaveLength(1);
    expect(ics.match(/END:VEVENT/g)).toHaveLength(1);
    expect(lines).toContain("DTSTART;VALUE=DATE:20261231");
    expect(lines).toContain("DTEND;VALUE=DATE:20270101");
    expect(lines).toContain("DTSTAMP:20261202T080000Z");
    expect(ics.endsWith("\r\n")).toBe(true);
  });

  it("escapes the title and carries nothing else about the person", () => {
    expect(lines).toContain("SUMMARY:Reply to the landlord\\, by post\\; urgent");
    expect(ics).not.toMatch(/DESCRIPTION|ATTENDEE|ORGANIZER|URL|LOCATION|ATTACH/);
    expect(lines.filter((l) => l.startsWith("UID:"))[0]).toMatch(/^UID:[0-9a-f]+-20261231@causius$/);
  });

  it("is stable for the same title and date, and differs otherwise", () => {
    const uid = (t: string, d: string) => deadlineIcs({ title: t, due: d, now }).match(/UID:(.*)\r/)![1];
    expect(uid("a", "2026-12-31")).toBe(uid("a", "2026-12-31"));
    expect(uid("a", "2026-12-31")).not.toBe(uid("b", "2026-12-31"));
  });

  it("folds long lines at 75 octets without splitting a character", () => {
    const long = deadlineIcs({ title: "Fällig: " + "ü".repeat(120), due: "2026-12-31", now });
    for (const line of long.split("\r\n")) expect(new TextEncoder().encode(line).length).toBeLessThanOrEqual(75);
    const unfolded = long.replace(/\r\n /g, "");
    expect(unfolded).toContain("SUMMARY:Fällig: " + "ü".repeat(120));
  });

  it("rolls the end date over a month and a year", () => {
    expect(deadlineIcs({ title: "x", due: "2026-02-28", now })).toContain("DTEND;VALUE=DATE:20260301");
  });
});
