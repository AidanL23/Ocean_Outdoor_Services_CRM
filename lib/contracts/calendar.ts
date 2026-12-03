// The service schedule calendar on a contract's last page: every month of a year, weeks
// from Sunday, with the visit days marked. Pure, unit tested in calendar.test.ts.

import { MONTH_NAMES } from "@/lib/agreements/constants";

/** A day of the month, or null for a blank cell before the 1st or after the last day. */
export type CalendarCell = { day: number; date: string; visit: boolean } | null;
export type CalendarMonth = { name: string; weeks: CalendarCell[][] };
export type CalendarYear = { year: number; months: CalendarMonth[] };

const pad = (n: number) => String(n).padStart(2, "0");

/** Every month of the year, with the dates in `visits` ("YYYY-MM-DD") marked. */
export function yearCalendar(year: number, visits: ReadonlySet<string>): CalendarYear {
  const months = MONTH_NAMES.map((name, m) => {
    const firstWeekday = new Date(Date.UTC(year, m, 1)).getUTCDay();
    const days = new Date(Date.UTC(year, m + 1, 0)).getUTCDate();
    const cells: CalendarCell[] = Array.from({ length: firstWeekday }, () => null);
    for (let day = 1; day <= days; day++) {
      const date = `${year}-${pad(m + 1)}-${pad(day)}`;
      cells.push({ day, date, visit: visits.has(date) });
    }
    while (cells.length % 7 !== 0) cells.push(null);
    const weeks: CalendarCell[][] = [];
    for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7));
    return { name, weeks };
  });
  return { year, months };
}

/**
 * The calendar years to show: those with a visit, or with none, those the term covers
 * (an agreement from November to March gets two pages).
 */
export function calendarYears(visitDates: readonly string[], startDate: string, endDate: string): number[] {
  const source = visitDates.length > 0 ? visitDates : [startDate, endDate];
  const years = source.map((d) => Number(d.slice(0, 4)));
  const first = Math.min(...years);
  const last = Math.max(...years);
  return Array.from({ length: last - first + 1 }, (_, i) => first + i);
}
