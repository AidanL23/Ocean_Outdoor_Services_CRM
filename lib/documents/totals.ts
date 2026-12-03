// Money on estimates and invoices (Phase 6a). Pure, unit tested in totals.test.ts.

import { lineComputations, type LineItemInput } from "@/lib/invoices/calc";

/** Rounds to whole cents, so sums of prices like 0.1 + 0.2 don't show stray fractions. */
export function roundCents(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export type DocumentTotals = {
  /** Sum of the lines (after any line discount). */
  subtotal: number;
  tax: number;
  /** Subtotal plus tax: an estimate's "Expected Project Price", an invoice's "Total Project". */
  total: number;
  /** Payments recorded (deposits included). */
  paid: number;
  /** What is still owed: total minus payments. */
  amountDue: number;
  /** Total plus the allowance: the most the project can cost without a change order. */
  maxPrice: number;
  /** Total minus the deposit: the balance due on completion (estimates). */
  balance: number;
};

export function documentTotals({
  lines,
  taxRate,
  payments = [],
  allowance = null,
  deposit = null,
}: {
  lines: LineItemInput[];
  taxRate: number;
  payments?: { amount: number }[];
  allowance?: number | null;
  deposit?: number | null;
}): DocumentTotals {
  const subtotal = roundCents(lines.reduce((sum, line) => sum + roundCents(lineComputations(line).total), 0));
  const tax = roundCents(subtotal * taxRate);
  const total = roundCents(subtotal + tax);
  const paid = roundCents(payments.reduce((sum, p) => sum + p.amount, 0));
  return {
    subtotal,
    tax,
    total,
    paid,
    amountDue: roundCents(total - paid),
    maxPrice: roundCents(total + (allowance ?? 0)),
    balance: roundCents(total - (deposit ?? 0)),
  };
}

/** "$3,200" for whole dollars (as on Robbie's V4 documents), "$3,200.50" otherwise. */
export function formatMoney(value: number): string {
  const rounded = roundCents(value);
  const whole = Number.isInteger(rounded);
  return rounded.toLocaleString("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: whole ? 0 : 2,
    maximumFractionDigits: whole ? 0 : 2,
  });
}

/** A tax rate as a percentage: 0.07 → "7%", 0.0675 → "6.75%". */
export function formatTaxRate(rate: number): string {
  return `${Number((rate * 100).toFixed(4))}%`;
}
