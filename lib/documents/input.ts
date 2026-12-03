// Parsing the estimate and invoice forms of Phase 6a: a document's details and wording,
// estimate status changes, and payments. Pure, unit tested in input.test.ts.

import { isYmd } from "@/lib/agreements/schedule";
import { parseMoney } from "@/lib/agreements/input";
import { parseTaxRate, TAX_RATE_ERROR, type Parsed } from "@/lib/invoices/input";
import { isEstimateStatus, type DocumentType, type EstimateStatus } from "@/lib/invoices/status";
import { unknownPlaceholders } from "./wording";

type FormLike = { get(name: string): FormDataEntryValue | null };

const field = (form: FormLike, name: string) => String(form.get(name) ?? "").trim();
/** Multi-line text: trimmed, Windows line breaks made plain; null if blank. */
const longText = (form: FormLike, name: string) =>
  String(form.get(name) ?? "").replace(/\r\n/g, "\n").trim() || null;

/** What can change on a document after it's created (not its client, project or number). */
export type DocumentDetails = {
  title: string | null;
  summary: string | null;
  invoice_date: string;
  due_date: string | null;
  tax_rate: number;
  payment_method_text: string | null;
  /** Invoices only (estimates keep theirs unchanged). */
  message?: string | null;
  /** Estimates only. */
  allowance_amount?: number | null;
  deposit_amount?: number | null;
  deposit_description?: string | null;
  allowance_text?: string | null;
  payment_terms_text?: string | null;
  approval_text?: string | null;
};

/** An optional amount above 0: blank is none; 0 counts as none too. */
function optionalAmount(form: FormLike, name: string, label: string): Parsed<number | null> {
  const text = field(form, name);
  if (!text) return { ok: true, value: null };
  const amount = parseMoney(text);
  if (amount === null) return { ok: false, error: `Enter the ${label} in dollars, e.g. 1030 or 1030.50, or leave it blank.` };
  return { ok: true, value: amount === 0 ? null : amount };
}

const WORDING_FIELDS = [
  ["allowance_text", "allowance paragraph"],
  ["payment_terms_text", "payment terms"],
  ["approval_text", "approval and scheduling text"],
] as const;

export function parseDocumentDetailsForm(form: FormLike, type: DocumentType): Parsed<DocumentDetails> {
  const estimate = type === "estimate";
  const date = field(form, "invoice_date");
  if (!isYmd(date)) return { ok: false, error: `Enter the ${estimate ? "estimate" : "invoice"} date.` };

  const dueLabel = estimate ? "good-until date" : "due date";
  const dueDate = field(form, "due_date") || null;
  if (dueDate !== null && !isYmd(dueDate)) return { ok: false, error: `Enter a valid ${dueLabel}.` };
  if (dueDate !== null && dueDate < date) {
    return { ok: false, error: `The ${dueLabel} can't be before the ${estimate ? "estimate" : "invoice"} date.` };
  }

  const taxRate = parseTaxRate(field(form, "tax_rate"));
  if (taxRate === null) return { ok: false, error: TAX_RATE_ERROR };

  const common = {
    title: field(form, "title") || null,
    summary: longText(form, "summary"),
    invoice_date: date,
    due_date: dueDate,
    tax_rate: taxRate,
    payment_method_text: field(form, "payment_method_text") || null,
  };
  if (!estimate) return { ok: true, value: { ...common, message: longText(form, "message") } };

  const allowance = optionalAmount(form, "allowance_amount", "allowance");
  if (!allowance.ok) return allowance;
  const deposit = optionalAmount(form, "deposit_amount", "deposit");
  if (!deposit.ok) return deposit;

  const wording: Record<string, string | null> = {};
  for (const [name, label] of WORDING_FIELDS) {
    const text = longText(form, name);
    const unknown = unknownPlaceholders(text ?? "");
    if (unknown.length > 0) {
      return { ok: false, error: `The ${label} has an unknown placeholder: ${unknown.map((k) => `{${k}}`).join(", ")}.` };
    }
    wording[name] = text;
  }

  return {
    ok: true,
    value: {
      ...common,
      allowance_amount: allowance.value,
      deposit_amount: deposit.value,
      deposit_description: field(form, "deposit_description") || null,
      allowance_text: wording.allowance_text,
      payment_terms_text: wording.payment_terms_text,
      approval_text: wording.approval_text,
    },
  };
}

/** Why an estimate can't go from `from` to `to`, or null if it can. Any change is allowed. */
export function estimateStatusChangeError(from: string, to: unknown): string | null {
  if (!isEstimateStatus(to)) return "Unknown estimate status.";
  if (from === to) return "The estimate already has this status.";
  return null;
}

export function parseEstimateStatusForm(form: FormLike, current: string): Parsed<EstimateStatus> {
  const status = field(form, "status");
  const error = estimateStatusChangeError(current, status);
  if (error) return { ok: false, error };
  return { ok: true, value: status as EstimateStatus };
}

/** The standard wording in settings: copied to each new document. */
export type WordingSettings = {
  estimate_allowance_text: string;
  estimate_payment_terms_text: string;
  estimate_approval_text: string;
  invoice_message: string;
};

const SETTINGS_WORDING = [
  ["estimate_allowance_text", "allowance paragraph"],
  ["estimate_payment_terms_text", "payment terms"],
  ["estimate_approval_text", "approval and scheduling text"],
  ["invoice_message", "invoice message"],
] as const;

export function parseWordingSettingsForm(form: FormLike): Parsed<WordingSettings> {
  const value = {} as WordingSettings;
  for (const [name, label] of SETTINGS_WORDING) {
    const text = longText(form, name) ?? "";
    // The invoice message is shown as typed (no placeholders).
    const unknown = name === "invoice_message" ? [] : unknownPlaceholders(text);
    if (unknown.length > 0) {
      return { ok: false, error: `The ${label} has an unknown placeholder: ${unknown.map((k) => `{${k}}`).join(", ")}.` };
    }
    value[name] = text;
  }
  return { ok: true, value };
}

export type PaymentInput = {
  payment_date: string;
  amount: number;
  method: string | null;
  note: string | null;
};

export function parsePaymentForm(form: FormLike): Parsed<PaymentInput> {
  const date = field(form, "payment_date");
  if (!isYmd(date)) return { ok: false, error: "Enter the payment date." };
  const amount = parseMoney(field(form, "amount"));
  if (amount === null || amount === 0) return { ok: false, error: "Enter the amount paid, e.g. 3305 or 3305.50." };
  return {
    ok: true,
    value: { payment_date: date, amount, method: field(form, "method") || null, note: field(form, "note") || null },
  };
}
