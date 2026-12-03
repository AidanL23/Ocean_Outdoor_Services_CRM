// Single source of truth for document types and invoice and estimate statuses, and which
// changes between invoice statuses are allowed. Keep in sync with invoices_document_type_check
// and invoices_status_check in supabase/migrations/008_estimates_and_documents.sql.
// Invoices are never deleted: they are voided (final) or marked uncollectible (reversible).

/** The invoices table holds estimates too (migration 008). */
export const DOCUMENT_TYPES = ["estimate", "invoice"] as const;
export type DocumentType = (typeof DOCUMENT_TYPES)[number];

export function isDocumentType(value: unknown): value is DocumentType {
  return DOCUMENT_TYPES.some((t) => t === value);
}

export const ESTIMATE_STATUSES = [
  { value: "draft", label: "Draft" },
  { value: "sent", label: "Sent" },
  { value: "accepted", label: "Accepted" },
  { value: "declined", label: "Declined" },
  { value: "expired", label: "Expired" },
] as const;

export type EstimateStatus = (typeof ESTIMATE_STATUSES)[number]["value"];

export const DRAFT_ESTIMATE_STATUS: EstimateStatus = "draft";

export function isEstimateStatus(value: unknown): value is EstimateStatus {
  return ESTIMATE_STATUSES.some((s) => s.value === value);
}

export function estimateStatusLabel(status: string): string {
  return ESTIMATE_STATUSES.find((s) => s.value === status)?.label ?? status;
}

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
