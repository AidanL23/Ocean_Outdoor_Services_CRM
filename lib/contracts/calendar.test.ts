import { describe, expect, it } from "vitest";
import { calendarYears, yearCalendar } from "./calendar";

describe("yearCalendar", () => {
  it("lays out each month in weeks from Sunday, as on the 702 calendar", () => {
    const { months } = yearCalendar(2026, new Set(["2026-03-03"]));
    expect(months).toHaveLength(12);
    // March 2026 starts on a Sunday and has 5 weeks; the 3rd (Tuesday) is a visit.
    const march = months[2];
    expect(march.name).toBe("March");
    expect(march.weeks).toHaveLength(5);
    expect(march.weeks[0][0]).toEqual({ day: 1, date: "2026-03-01", visit: false });
    expect(march.weeks[0][2]).toEqual({ day: 3, date: "2026-03-03", visit: true });
    // January 2026 starts on a Thursday: four blank cells first.
    expect(months[0].weeks[0].slice(0, 5)).toEqual([null, null, null, null, { day: 1, date: "2026-01-01", visit: false }]);
    // Every week is a full row of 7.
    expect(months.every((m) => m.weeks.every((w) => w.length === 7))).toBe(true);
  });

  it("counts February 28 days, and 29 in a leap year", () => {
    const days = (year: number) => yearCalendar(year, new Set()).months[1].weeks.flat().filter(Boolean).length;
    expect(days(2026)).toBe(28);
    expect(days(2028)).toBe(29);
  });
});

describe("calendarYears", () => {
  it("covers the years with visits, or the term without any", () => {
    expect(calendarYears(["2026-03-03", "2026-10-27"], "2026-03-01", "2026-10-31")).toEqual([2026]);
    expect(calendarYears(["2026-11-03", "2027-02-23"], "2026-11-01", "2027-03-31")).toEqual([2026, 2027]);
    expect(calendarYears([], "2026-11-01", "2027-03-31")).toEqual([2026, 2027]);
  });
});
