import { describe, expect, it } from "vitest";
import { calendarTable, dayLabel, inferYear, weekdayOf, withCorrectWeekdays } from "./dates";

const TODAY = "2026-12-06"; // a Sunday

describe("weekdayOf", () => {
  it("names the weekday of a date in each language", () => {
    expect(weekdayOf("2026-12-04", "en")).toBe("Friday");
    expect(weekdayOf("2026-12-04", "de")).toBe("Freitag");
    expect(weekdayOf("2026-12-04", "fr")).toBe("vendredi");
    expect(weekdayOf("2026-12-04", "it")).toMatch(/venerd/);
    expect(weekdayOf(TODAY, "en")).toBe("Sunday");
  });
  it("is not moved by the time zone", () => {
    expect(dayLabel("2026-12-04")).toBe("Fri 2026-12-04");
  });
  it("lists the next days with their weekdays", () => {
    const table = calendarTable(TODAY, 21).split("\n");
    expect(table).toHaveLength(21);
    expect(table[0]).toBe("2026-12-06 Sunday");
    expect(table[5]).toBe("2026-12-11 Friday");
  });
});

describe("inferYear", () => {
  it("takes the year that puts the date nearest to today", () => {
    expect(inferYear(12, 4, TODAY)).toBe("2026-12-04");
    expect(inferYear(12, 4, "2027-01-05")).toBe("2026-12-04");
    expect(inferYear(1, 8, "2026-12-30")).toBe("2027-01-08");
  });
  it("finds the leap year for 29 February", () => {
    expect(inferYear(2, 29, TODAY)).toBe("2028-02-29");
  });
});

describe("withCorrectWeekdays", () => {
  const fix = (t: string, locale = "en", today = TODAY) => withCorrectWeekdays(t, { today, locale });

  it("corrects the weekdays a model guessed", () => {
    expect(fix("Mon 4 Dec, Tue 5 Dec")).toBe("Fri 4 Dec, Sat 5 Dec");
    expect(fix("On Monday, 4 December please")).toBe("On Friday, 4 December please");
    expect(fix("Monday December 4th")).toBe("Friday December 4th");
  });
  it("keeps the language and the form: German", () => {
    expect(fix("Mo. 4. Dezember", "de")).toBe("Fr. 4. Dezember");
    expect(fix("Montag, 4. Dezember", "de")).toBe("Freitag, 4. Dezember");
    expect(fix("Di, 4.12.", "de")).toBe("Fr, 4.12.");
  });
  it("keeps the language and the form: French", () => {
    expect(fix("lun. 4 décembre", "fr")).toBe("ven. 4 décembre");
    expect(fix("ven. 4 décembre", "fr")).toBe("ven. 4 décembre");
    expect(fix("Lundi 4 décembre", "fr")).toBe("Vendredi 4 décembre");
  });
  it("keeps the language and the form: Italian", () => {
    expect(fix("lunedì 4 dicembre", "it")).toBe("venerdì 4 dicembre");
    expect(fix("lun 4 dic", "it")).toBe("ven 4 dic");
    expect(fix("mar 4 dicembre", "it")).toBe("ven 4 dicembre");
  });
  it("reads an ISO date", () => {
    expect(fix("Mon 2026-12-04")).toBe("Fri 2026-12-04");
  });
  it("uses the year that is nearest, including a leap day", () => {
    expect(fix("Mon 29 Feb")).toBe("Tue 29 Feb"); // 2028-02-29 is a Tuesday
    expect(fix("Tuesday 29 February 2028")).toBe("Tuesday 29 February 2028");
  });
  it("reads a December text in January as last December", () => {
    expect(fix("Mon 4 Dec", "en", "2027-01-05")).toBe("Fri 4 Dec");
  });
  it("leaves a text with no weekday before a date alone", () => {
    const t = "The letter is dated 4 December and the deadline is 11 Dec. Monday is a holiday.";
    expect(fix(t)).toBe(t);
  });
  it("leaves a correct weekday alone", () => {
    const t = "Fri 4 Dec and Friday, 11 December";
    expect(fix(t)).toBe(t);
  });
  it("does not read ordinary words as weekdays", () => {
    const t = "We do 4 things, so 5 more";
    expect(fix(t)).toBe(t);
  });
});

describe("dates stated in a text", () => {
  it("reads every date, in any of the four languages", async () => {
    const { datesIn } = await import("./dates");
    expect(datesIn("Letter of 3 Oct 2026, reply by 11. Dezember, or 2026-12-14 at the latest, le 5 janvier 2027, 7 dicembre", TODAY)).toEqual([
      "2026-10-03", "2026-12-11", "2026-12-14", "2027-01-05", "2026-12-07",
    ]);
  });
  it("finds the dates given as a time limit, and only those", async () => {
    const { statedDeadlineDates } = await import("./dates");
    const text = "Dated 2 December 2026. Frist: 11. Dezember 2026. Please reply by December 14. We met on 1 December.";
    expect(statedDeadlineDates(text, TODAY).sort()).toEqual(["2026-12-11", "2026-12-14"]);
    expect(statedDeadlineDates("délai: 15 décembre; scadenza entro il 20 dicembre", TODAY).sort()).toEqual(["2026-12-15", "2026-12-20"]);
    expect(statedDeadlineDates("The assessment is dated 2 October 2026.", TODAY)).toEqual([]);
  });
});
