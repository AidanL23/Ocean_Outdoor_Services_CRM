// Parsing the invoice forms: a new invoice, line items and status changes.
// Pure, unit tested in input.test.ts.

import { isYmd } from "@/lib/agreements/schedule";
import { parseMoney } from "@/lib/agreements/input";
import { invoiceStatusChangeError, needsStatusReason, type InvoiceStatus } from "./status";

type FormLike = { get(name: string): FormDataEntryValue | null };
export type Parsed<T> = { ok: true; value: T } | { ok: false; error: string };

const field = (form: FormLike, name: string) => String(form.get(name) ?? "").trim();

/** A plain non-negative number ("2", "1.5"); null if blank or not a number. */
function parseNumber(value: string): number | null {
  if (!/^\d+(\.\d+)?$/.test(value)) return null;
  return Number(value);
}

/** A tax rate as a fraction from 0 to 1 (0.07 = 7%); null if blank, not a number or above 1. */
export function parseTaxRate(value: string): number | null {
  const rate = parseNumber(value.trim());
  return rate === null || rate > 1 ? null : rate;
}

export const TAX_RATE_ERROR = "Enter the tax rate as a fraction from 0 to 1, e.g. 0.07 for 7%.";

/**
 * A new invoice: its client and, optionally, one of the client's projects (job). Its dates,
 * tax rate and message start from settings and are changed on its edit page.
 */
export type NewInvoice = { client_id: string; job_id: string | null };

export function parseNewInvoiceForm(form: FormLike): Parsed<NewInvoice> {
  const clientId = field(form, "client_id");
  if (!clientId) return { ok: false, error: "Choose a client." };
  return { ok: true, value: { client_id: clientId, job_id: field(form, "job_id") || null } };
}

export type LineItem = {
  line_date: string | null;
  description: string;
  action: string | null;
  qty: number;
  unit_price: number;
  discount_pct: number;
};

/** A line item, added or edited. Fixes gap G3 (docs/test-plan.md). */
export function parseLineItemForm(form: FormLike): Parsed<LineItem> {
  const description = field(form, "description");
  if (!description) return { ok: false, error: "Enter a description." };

  const lineDate = field(form, "line_date") || null;
  if (lineDate !== null && !isYmd(lineDate)) return { ok: false, error: "Enter a valid date." };

  const qty = parseNumber(field(form, "qty"));
  if (qty === null || qty === 0) return { ok: false, error: "Enter a quantity above 0." };

  const unitPrice = parseMoney(field(form, "unit_price"));
  if (unitPrice === null) return { ok: false, error: "Enter the unit price, e.g. 65 or 65.50." };

  const discountText = field(form, "discount_pct");
  const discount = discountText === "" ? 0 : parseNumber(discountText);
  if (discount === null || discount > 100) {
    return { ok: false, error: "Enter a discount from 0 to 100%." };
  }

  return {
    ok: true,
    value: {
      line_date: lineDate,
      description,
      action: field(form, "action") || null,
      qty,
      unit_price: unitPrice,
      discount_pct: discount,
    },
  };
}

export type StatusChange = {
  status: InvoiceStatus;
  status_reason: string | null;
  status_date: string | null;
};

/**
 * Changing an invoice's status from `current`. Void and uncollectible need a reason and
 * a date; going back to unpaid or paid clears them.
 */
export function parseStatusChangeForm(form: FormLike, current: string): Parsed<StatusChange> {
  const status = field(form, "status");
  const error = invoiceStatusChangeError(current, status);
  if (error) return { ok: false, error };
  const to = status as InvoiceStatus;

  if (!needsStatusReason(to)) {
    return { ok: true, value: { status: to, status_reason: null, status_date: null } };
  }
  const reason = field(form, "status_reason");
  if (!reason) return { ok: false, error: "Enter a reason." };
  const date = field(form, "status_date");
  if (!isYmd(date)) return { ok: false, error: "Enter a date." };
  return { ok: true, value: { status: to, status_reason: reason, status_date: date } };
}
