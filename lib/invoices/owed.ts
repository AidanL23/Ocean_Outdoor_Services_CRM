// What an estimate or invoice comes to, what is still owed, and whether it's overdue, for
// the lists that show them (Phase 8e). One overdue rule for the dashboard, the Invoices
// list and the invoice, client and project pages. Pure, unit tested in owed.test.ts.

import { formatDate } from "@/lib/agreements/schedule";
import { documentTotals, formatMoney } from "@/lib/documents/totals";

/**
 * Payments cover an invoice that isn't marked paid yet. With no payments, nothing due
 * means an invoice not filled in yet, not a paid one.
 */
export const isPaidInFull = (amountDue: number, paymentCount: number) => amountDue <= 0 && paymentCount > 0;

/** An unpaid invoice past its due date (one due today isn't yet) that payments don't cover. */
export function isOverdue(
  invoice: { status: string; due_date: string | null; amountDue: number; paymentCount: number },
  today: string
): boolean {
  return (
    invoice.status === "unpaid" &&
    !isPaidInFull(invoice.amountDue, invoice.paymentCount) &&
    invoice.due_date !== null &&
    invoice.due_date < today
  );
}

/** An estimate or invoice as read for a list: numbers may come from the database as strings. */
export type ListedDocumentRow = {
  document_type: string;
  status: string;
  invoice_date: string;
  due_date: string | null;
  tax_rate: number | string;
  invoice_line_items: { qty: number | string; unit_price: number | string; discount_pct: number | string }[];
  payments: { amount: number | string }[];
};

export type ListedDocument = {
  total: number;
  amountDue: number;
  overdue: boolean;
  /** For the badge: "overdue" in place of "unpaid" when it is. */
  shownStatus: string;
  /** "Due Dec 8, 2026", "Good until Dec 24, 2026", or its date. */
  when: string;
  /** `when`, then what is still due after a part payment: "Due Dec 8, 2026 · $1,850 still due". */
  detail: string;
};

export function listedDocument(row: ListedDocumentRow, today: string): ListedDocument {
  const { total, amountDue } = documentTotals({
    lines: row.invoice_line_items.map((l) => ({
      qty: Number(l.qty),
      unit_price: Number(l.unit_price),
      discount_pct: Number(l.discount_pct),
    })),
    taxRate: Number(row.tax_rate),
    payments: row.payments.map((p) => ({ amount: Number(p.amount) })),
  });
  const overdue = isOverdue({ ...row, amountDue, paymentCount: row.payments.length }, today);
  const owing = row.status === "unpaid" && !isPaidInFull(amountDue, row.payments.length);

  let when = formatDate(row.invoice_date);
  let detail: string | null = null;
  if (row.document_type === "estimate") {
    // The good-until date matters while the estimate is still open.
    if (row.due_date && (row.status === "draft" || row.status === "sent")) when = `Good until ${formatDate(row.due_date)}`;
  } else if (owing) {
    if (row.due_date) when = `Due ${formatDate(row.due_date)}`;
    if (amountDue < total) detail = `${when} · ${formatMoney(amountDue)} still due`;
  }

  return { total, amountDue, overdue, shownStatus: overdue ? "overdue" : row.status, when, detail: detail ?? when };
}
