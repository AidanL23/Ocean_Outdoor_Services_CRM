// The company profile and document settings (Phase 5): parsing the settings forms,
// checking a logo upload, and the next P/M numbers. Pure, unit tested in profile.test.ts.

import { parseTaxRate, TAX_RATE_ERROR, type Parsed } from "@/lib/invoices/input";

type FormLike = { get(name: string): FormDataEntryValue | null };

const field = (form: FormLike, name: string) => String(form.get(name) ?? "").trim();

export type CompanyProfile = {
  company_name: string;
  company_address: string;
  company_phone: string;
  company_email: string;
  sender_email: string;
  payment_instructions: string;
};

/** Loose on purpose: something@something.something, no spaces. */
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Address lines: each trimmed, blank lines dropped. */
function addressLines(value: string): string {
  return value
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .join("\n");
}

export function parseCompanyProfileForm(form: FormLike): Parsed<CompanyProfile> {
  const companyName = field(form, "company_name");
  if (!companyName) return { ok: false, error: "Enter the company name." };

  const companyEmail = field(form, "company_email");
  if (companyEmail && !EMAIL.test(companyEmail)) return { ok: false, error: "Enter a valid company email." };

  const senderEmail = field(form, "sender_email");
  if (senderEmail && !EMAIL.test(senderEmail)) return { ok: false, error: "Enter a valid sender email." };

  return {
    ok: true,
    value: {
      company_name: companyName,
      company_address: addressLines(String(form.get("company_address") ?? "")),
      company_phone: field(form, "company_phone"),
      company_email: companyEmail,
      sender_email: senderEmail,
      payment_instructions: field(form, "payment_instructions"),
    },
  };
}

export type DocumentSettings = {
  default_tax_rate: number;
  estimate_valid_days: number;
  invoice_due_days: number;
  next_project_number: number;
  next_maintenance_number: number;
};

/** A whole number from min to max; null otherwise. */
function parseWhole(value: string, min: number, max: number): number | null {
  if (!/^\d+$/.test(value)) return null;
  const n = Number(value);
  return n >= min && n <= max ? n : null;
}

const MAX_DAYS = 365;
const MAX_NUMBER = 999_999_999;

export function parseDocumentSettingsForm(form: FormLike): Parsed<DocumentSettings> {
  const taxRate = parseTaxRate(field(form, "default_tax_rate"));
  if (taxRate === null) return { ok: false, error: `Default tax rate: ${TAX_RATE_ERROR}` };

  const validDays = parseWhole(field(form, "estimate_valid_days"), 0, MAX_DAYS);
  if (validDays === null) return { ok: false, error: `Enter how many days an estimate is valid (0 to ${MAX_DAYS}).` };

  const dueDays = parseWhole(field(form, "invoice_due_days"), 0, MAX_DAYS);
  if (dueDays === null) return { ok: false, error: `Enter how many days until an invoice is due (0 to ${MAX_DAYS}).` };

  const nextProject = parseWhole(field(form, "next_project_number"), 1, MAX_NUMBER);
  if (nextProject === null) return { ok: false, error: "Enter the next project number as a whole number, e.g. 1087." };

  const nextMaintenance = parseWhole(field(form, "next_maintenance_number"), 1, MAX_NUMBER);
  if (nextMaintenance === null) {
    return { ok: false, error: "Enter the next maintenance invoice number as a whole number, e.g. 11001." };
  }

  return {
    ok: true,
    value: {
      default_tax_rate: taxRate,
      estimate_valid_days: validDays,
      invoice_due_days: dueDays,
      next_project_number: nextProject,
      next_maintenance_number: nextMaintenance,
    },
  };
}

/**
 * What to save from the form: the next numbers only if they were changed on it. The form
 * sends the numbers it was loaded with (loaded_next_project_number, ...), so a form left open
 * while projects or invoices were created doesn't move a next number back. The database
 * refuses a next number that is already used (migration 007).
 */
export function documentSettingsChanges(settings: DocumentSettings, form: FormLike): Partial<DocumentSettings> {
  const { next_project_number, next_maintenance_number, ...defaults } = settings;
  const changed = (name: string, value: number) => field(form, `loaded_${name}`) !== String(value);
  return {
    ...defaults,
    ...(changed("next_project_number", next_project_number) && { next_project_number }),
    ...(changed("next_maintenance_number", next_maintenance_number) && { next_maintenance_number }),
  };
}

export const LOGO_TYPES: Record<string, string> = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/webp": "webp",
};
export const LOGO_MAX_BYTES = 2 * 1024 * 1024;

/** Why a logo file can't be used (type or size), or null. Matches the "branding" bucket's limits. */
export function logoError(file: { type: string; size: number }): string | null {
  if (file.size === 0) return "Choose an image file.";
  if (!(file.type in LOGO_TYPES)) return "The logo must be a PNG, JPEG or WebP image.";
  if (file.size > LOGO_MAX_BYTES) return "The logo must be 2 MB or smaller.";
  return null;
}
