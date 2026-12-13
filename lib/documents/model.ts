// What an estimate or invoice document shows, worked out from its database rows and the
// company settings (Phase 6a). Pure, unit tested in model.test.ts; render.ts turns it into
// HTML, and load.ts (server only) reads the rows.

import { formatLongDate, formatShortDate, splitAddress } from "@/lib/invoices/format";
import type { DocumentType } from "@/lib/invoices/status";
import { documentTotals, formatMoney, formatTaxRate, type DocumentTotals } from "./totals";
import { fillWording, withoutDeposit, type WordingValues } from "./wording";

export type DocumentRow = {
  document_type: DocumentType;
  /** The project; null on a maintenance invoice, which doesn't say "Project". */
  job_id?: string | null;
  /** null on a draft invoice. */
  number: string | null;
  title: string | null;
  summary: string | null;
  invoice_date: string;
  due_date: string | null;
  tax_rate: number;
  allowance_amount: number | null;
  deposit_amount: number | null;
  deposit_description: string | null;
  allowance_text: string | null;
  payment_terms_text: string | null;
  approval_text: string | null;
  payment_method_text: string | null;
  message: string | null;
};

export type DocumentLineRow = {
  line_date: string | null;
  description: string;
  qty: number;
  unit_price: number;
  discount_pct: number;
};

export type PaymentRow = { payment_date: string; amount: number; is_deposit: boolean };

export type Company = {
  name: string;
  /** Address lines, one per line. */
  address: string;
  phone: string;
  email: string;
  /** The logo as a data: URI, or null. */
  logo: string | null;
  /** The company colour from settings, e.g. "#1d4ed8". */
  accent: string;
};

/** A row of a totals table: label, amount, and whether it is a bold total. */
export type SummaryRow = { label: string; amount: string; emphasis?: "total" | "due" };

export type DocumentModel = {
  type: DocumentType;
  heading: "ESTIMATE" | "INVOICE";
  number: string;
  title: string;
  company: Company;
  billTo: { name: string; lines: string[] };
  /** Label and value pairs beside the bill-to block: number, date, good until / due by. */
  facts: { label: string; value: string }[];
  summary: string;
  pricingHeading: "Project Pricing" | "Pricing";
  /** Estimates have no date column; invoices always do (as on V4). */
  showLineDates: boolean;
  lines: { date: string; description: string; amount: string }[];
  /** Rows under the lines: subtotal and tax (when taxed), the total, payments, amount due. */
  pricingRows: SummaryRow[];
  /** Estimates only: allowance, project range and deposit. Empty when there are none. */
  estimateSummary: SummaryRow[];
  allowanceText: string;
  paymentTerms: string;
  approval: string;
  paymentMethod: string;
  message: string;
  totals: DocumentTotals;
};

export function buildDocumentModel({
  doc,
  lines,
  payments,
  clientName,
  address,
  company,
}: {
  doc: DocumentRow;
  lines: DocumentLineRow[];
  payments: PaymentRow[];
  clientName: string;
  /** The property's address ("1 Cowrie Lane, Wrightsville Beach, NC 28480"), or null. */
  address: string | null;
  company: Company;
}): DocumentModel {
  const estimate = doc.document_type === "estimate";
  const maintenance = !estimate && doc.job_id === null;
  const allowance = estimate ? doc.allowance_amount : null;
  const deposit = estimate ? doc.deposit_amount : null;
  // An estimate's own payments (a deposit received) aren't shown on it.
  const shownPayments = estimate ? [] : payments;
  const totals = documentTotals({
    lines,
    taxRate: doc.tax_rate,
    payments: shownPayments,
    allowance,
    deposit,
  });

  const values: WordingValues = {
    company_name: company.name,
    expected_price: formatMoney(totals.total),
    allowance: formatMoney(allowance ?? 0),
    max_price: formatMoney(totals.maxPrice),
    deposit: formatMoney(deposit ?? 0),
    deposit_description: doc.deposit_description?.trim() ?? "",
    balance: formatMoney(totals.balance),
    payment_method: doc.payment_method_text?.trim() ?? "",
    good_until: formatLongDate(doc.due_date),
  };
  // With no deposit, the sentences about it are left out rather than asking for "$0".
  const fill = (text: string | null) => {
    const typed = text?.trim() ?? "";
    return fillWording(deposit ? typed : withoutDeposit(typed), values);
  };

  const { line1, line2 } = splitAddress(address);
  const pricingRows: SummaryRow[] = [];
  if (doc.tax_rate > 0) {
    pricingRows.push({ label: "Subtotal", amount: formatMoney(totals.subtotal) });
    pricingRows.push({ label: `Tax (${formatTaxRate(doc.tax_rate)})`, amount: formatMoney(totals.tax) });
  }
  pricingRows.push({
    label: estimate ? "Expected Project Price" : maintenance ? "Total" : "Total Project",
    amount: formatMoney(totals.total),
    emphasis: "total",
  });
  if (!estimate) {
    for (const p of shownPayments) {
      pricingRows.push({
        label: `${p.is_deposit ? "Deposit Paid" : "Payment"} on ${formatShortDate(p.payment_date)}`,
        amount: `Minus ${formatMoney(p.amount)}`,
        emphasis: "total",
      });
    }
    pricingRows.push({ label: "Amount Due For this Invoice", amount: formatMoney(totals.amountDue), emphasis: "due" });
  }

  const estimateSummary: SummaryRow[] = [];
  if (allowance) {
    estimateSummary.push({ label: "Unforeseen Conditions Allowance", amount: `Up to ${formatMoney(allowance)}` });
    estimateSummary.push({
      label: "Estimated Project Range",
      amount: `${formatMoney(totals.total)} to ${formatMoney(totals.maxPrice)}`,
    });
  }
  if (deposit) {
    const covers = doc.deposit_description?.trim();
    estimateSummary.push({
      label: `Deposit to Begin Work${covers ? ` (${covers})` : ""}`,
      amount: formatMoney(deposit),
      emphasis: "due",
    });
  }

  return {
    type: doc.document_type,
    heading: estimate ? "ESTIMATE" : "INVOICE",
    number: doc.number ?? "DRAFT",
    title: doc.title?.trim() ?? "",
    company,
    billTo: { name: clientName, lines: [line1, line2].filter(Boolean) },
    facts: [
      { label: estimate ? "ESTIMATE #:" : "INVOICE #:", value: doc.number ?? "DRAFT" },
      { label: "DATE:", value: formatLongDate(doc.invoice_date) },
      ...(doc.due_date ? [{ label: estimate ? "GOOD UNTIL:" : "DUE BY:", value: formatLongDate(doc.due_date) }] : []),
    ],
    summary: doc.summary?.trim() ?? "",
    pricingHeading: maintenance ? "Pricing" : "Project Pricing",
    showLineDates: !estimate,
    lines: lines.map((line) => ({
      date: formatShortDate(line.line_date),
      description: line.description,
      amount: formatMoney(documentTotals({ lines: [line], taxRate: 0 }).subtotal),
    })),
    pricingRows,
    estimateSummary,
    allowanceText: allowance ? fill(doc.allowance_text) : "",
    paymentTerms: estimate ? fill(doc.payment_terms_text) : "",
    approval: estimate ? fill(doc.approval_text) : "",
    paymentMethod: estimate ? "" : values.payment_method,
    message: estimate ? "" : doc.message?.trim() ?? "",
    totals,
  };
}
