import { addDays, isYmd } from "@/lib/agreements/schedule";

/**
 * A finished date typed in a date field. While a year is typed the field passes through
 * dates such as 0002-12-20 and 0020-12-20, which don't count.
 */
export function isTypedDate(value: string): boolean {
  return isYmd(value) && /^[1-9]/.test(value);
}

/**
 * The due (or good-until) date after the document date moves from `fromDate` to `toDate`:
 * it moves with it while it is still the date the settings give (`dueDays` after the
 * document date). A due date set by hand, or a blank one, stays as it is.
 */
export function followDueDate(fromDate: string, toDate: string, dueDate: string, dueDays: number): string {
  if (!isTypedDate(fromDate) || !isTypedDate(toDate)) return dueDate;
  return dueDate === addDays(fromDate, dueDays) ? addDays(toDate, dueDays) : dueDate;
}
