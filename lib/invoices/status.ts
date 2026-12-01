// Single source of truth for invoice statuses and which changes between them are
// allowed. Keep in sync with invoices_status_check in supabase/migrations/005_edit_delete.sql.
// Invoices are never deleted: they are voided (final) or marked uncollectible (reversible).

export const INVOICE_STATUSES = [
  { value: "unpaid", label: "Unpaid" },
  { value: "paid", label: "Paid" },
  { value: "void", label: "Void" },
  { value: "uncollectible", label: "Uncollectible" },
] as const;

export type InvoiceStatus = (typeof INVOICE_STATUSES)[number]["value"];

export function isInvoiceStatus(value: unknown): value is InvoiceStatus {
  return INVOICE_STATUSES.some((s) => s.value === value);
}

export function invoiceStatusLabel(status: string): string {
  return INVOICE_STATUSES.find((s) => s.value === status)?.label ?? status;
}

/** These need a reason and a date. */
export function needsStatusReason(status: InvoiceStatus): boolean {
  return status === "void" || status === "uncollectible";
}

/** A void invoice can't be edited or changed: fix a mistake with a new invoice. */
export function isInvoiceLocked(status: string): boolean {
  return status === "void";
}

/**
 * Why an invoice can't go from `from` to `to`, or null if it can.
 * - Void is final.
 * - Void: from unpaid or uncollectible (a paid invoice is marked unpaid first).
 * - Uncollectible: from unpaid only.
 * - Paid and unpaid: from any status but void.
 */
export function invoiceStatusChangeError(from: string, to: unknown): string | null {
  if (!isInvoiceStatus(to)) return "Unknown invoice status.";
  if (isInvoiceLocked(from)) return "This invoice is void, so it can't be changed.";
  if (from === to) return `This invoice is already ${invoiceStatusLabel(to).toLowerCase()}.`;
  if (to === "void" && from === "paid") {
    return "This invoice is paid. Mark it unpaid first if it really should be voided.";
  }
  if (to === "uncollectible" && from !== "unpaid") {
    return "Only an unpaid invoice can be marked uncollectible.";
  }
  return null;
}
