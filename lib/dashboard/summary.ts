// What the dashboard asks for attention: clients due for contact, unpaid invoices and
// visits. Pure (today's date and "now" are passed in), unit tested in summary.test.ts;
// load.ts reads the rows.

import { contactLevel, daysSince, type ContactThresholds } from "@/lib/contact/last-contact";
import { tracksLastContact } from "@/lib/clients/status";
import { addDays } from "@/lib/agreements/schedule";
import { documentTotals, roundCents } from "@/lib/documents/totals";
import type { LineItemInput } from "@/lib/invoices/calc";
import { isOverdue, isPaidInFull } from "@/lib/invoices/owed";

/** "Next visits" is this many days, today included. */
const NEXT_VISIT_DAYS = 7;

/** The last day "Next visits" covers. */
export const lastVisitDay = (today: string) => addDays(today, NEXT_VISIT_DAYS - 1);

/**
 * Leads and active clients whose last contact is yellow or red, longest ago first (so red
 * before yellow). Clients never contacted aren't listed: they have no date to be late from.
 */
export function dueForContact<T extends { status: string; lastContactAt: string | null }>(
  clients: readonly T[],
  thresholds: ContactThresholds,
  now: Date,
  timeZone: string
): T[] {
  return clients
    .map((client) => ({ client, days: daysSince(client.lastContactAt, now, timeZone) }))
    .filter(({ client, days }) => {
      const level = contactLevel(days, thresholds);
      return tracksLastContact(client.status) && (level === "yellow" || level === "red");
    })
    .sort((a, b) => b.days! - a.days!)
    .map(({ client }) => client);
}

export type UnpaidInvoice = {
  due_date: string | null;
  tax_rate: number;
  lines: LineItemInput[];
  payments: { amount: number }[];
};

/**
 * Unpaid invoices with what is still owed after payments, the earliest due first (so
 * overdue ones lead) and those with no due date last. One due today isn't overdue yet.
 * One whose payments cover it is `paidInFull` until it's marked as paid: it goes after the
 * rest, is never overdue and adds nothing to the totals, even if too much was paid.
 */
export function unpaidSummary<T extends UnpaidInvoice>(invoices: readonly T[], today: string) {
  const list = invoices
    .map((invoice) => {
      const { amountDue } = documentTotals({ lines: invoice.lines, taxRate: invoice.tax_rate, payments: invoice.payments });
      const paymentCount = invoice.payments.length;
      const paidInFull = isPaidInFull(amountDue, paymentCount);
      // Only unpaid invoices are passed in (see load.ts).
      const overdue = isOverdue({ status: "unpaid", due_date: invoice.due_date, amountDue, paymentCount }, today);
      return { ...invoice, amountDue, paidInFull, overdue };
    })
    .sort(
      (a, b) =>
        Number(a.paidInFull) - Number(b.paidInFull) || (a.due_date ?? "9999").localeCompare(b.due_date ?? "9999")
    );
  const sum = (rows: typeof list) =>
    roundCents(rows.reduce((total, i) => total + (i.paidInFull ? 0 : i.amountDue), 0));
  return { list, due: sum(list), overdue: sum(list.filter((i) => i.overdue)) };
}

/**
 * Planned visits split into those whose day has passed without being marked done or
 * skipped, and the coming days', grouped by day. Both earliest first.
 */
export function visitSummary<T extends { date: string }>(planned: readonly T[], today: string) {
  const sorted = [...planned].sort((a, b) => a.date.localeCompare(b.date));
  const last = lastVisitDay(today);
  const days: { date: string; visits: T[] }[] = [];
  for (const visit of sorted) {
    if (visit.date < today || visit.date > last) continue;
    if (days.at(-1)?.date !== visit.date) days.push({ date: visit.date, visits: [] });
    days.at(-1)!.visits.push(visit);
  }
  return { notMarked: sorted.filter((v) => v.date < today), days };
}
