"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { supabase } from "@/lib/supabase/server";
import { isInvoiceLocked } from "@/lib/invoices/status";
import { getCompanySettings } from "@/lib/settings";
import { parseLineItemForm, parseNewInvoiceForm, parseStatusChangeForm } from "@/lib/invoices/input";
import { addDays } from "@/lib/agreements/schedule";
import { calendarDate } from "@/lib/contact/last-contact";
import { APP_TIME_ZONE } from "@/lib/time-zone";

/** Result of an invoice form: an error to show, or saved. */
export type InvoiceFormState = { error: string | null; saved?: boolean };

const SAVED: InvoiceFormState = { error: null, saved: true };
const failed = (error: string): InvoiceFormState => ({ error });

/**
 * A new invoice for a client and, optionally, one of their projects; then opens its edit page.
 * The database numbers it (migration 006): after its project (P1087, P1087-2, ...), or the
 * next M number when it has no project. Its client and project can't change afterwards, so
 * its number never does. It starts dated today, due after the days in settings, with the
 * default tax rate, message and payment instructions from settings.
 */
export async function createInvoice(_prev: InvoiceFormState, formData: FormData): Promise<InvoiceFormState> {
  const parsed = parseNewInvoiceForm(formData);
  if (!parsed.ok) return failed(parsed.error);
  const invoice = parsed.value;

  // The title and summary start as the project's; the payment method line comes from settings.
  let job: { title: string; scope_of_work: string | null } | null = null;
  if (invoice.job_id) {
    try {
      job = await jobOfClient(invoice.job_id, invoice.client_id);
    } catch (e) {
      return failed(e instanceof Error ? e.message : String(e));
    }
  }
  const settings = await getCompanySettings();
  const today = calendarDate(new Date(), APP_TIME_ZONE);

  const { data, error } = await supabase
    .from("invoices")
    .insert({
      ...invoice,
      document_type: "invoice",
      invoice_date: today,
      due_date: addDays(today, settings.invoice_due_days),
      tax_rate: settings.default_tax_rate,
      message: settings.invoice_message || null,
      title: job?.title ?? null,
      summary: job?.scope_of_work ?? null,
      payment_method_text: settings.payment_instructions || null,
    })
    .select("id")
    .single();
  if (error) return failed(error.message);

  revalidatePath("/");
  revalidatePath("/invoices");
  revalidatePath(`/clients/${invoice.client_id}`);
  if (invoice.job_id) revalidatePath(`/projects/${invoice.job_id}`);
  redirect(`/invoices/${data.id}/edit`);
}

/** The job, if it belongs to the client (an invoice's job is one of its client's); throws otherwise. */
async function jobOfClient(jobId: string, clientId: string) {
  const { data, error } = await supabase
    .from("jobs")
    .select("title, scope_of_work")
    .eq("id", jobId)
    .eq("client_id", clientId)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) throw new Error("That project belongs to another client. Choose one of this client's projects, or none.");
  return data;
}

/** The invoice's status and client, or why it can't be changed (missing or void). */
async function editableInvoice(
  invoiceId: string
): Promise<{ invoice: { status: string; client_id: string } } | { error: string }> {
  const { data, error } = await supabase
    .from("invoices")
    .select("status, client_id")
    .eq("id", invoiceId)
    .maybeSingle();
  if (error) return { error: error.message };
  if (!data) return { error: "This invoice no longer exists." };
  if (isInvoiceLocked(data.status)) return { error: "This invoice is void, so it can't be changed." };
  return { invoice: data };
}

function revalidateInvoice(invoiceId: string, clientIds: (string | null)[]) {
  revalidatePath("/");
  revalidatePath("/invoices");
  revalidateLines(invoiceId);
  for (const id of new Set(clientIds)) if (id) revalidatePath(`/clients/${id}`);
}

/** An estimate's or invoice's page, after its lines change (both share the line items). */
function revalidateLines(documentId: string) {
  revalidatePath(`/invoices/${documentId}`);
  revalidatePath(`/estimates/${documentId}`);
  // Lines are edited on the edit page.
  revalidatePath(`/invoices/${documentId}/edit`);
  revalidatePath(`/estimates/${documentId}/edit`);
  revalidatePath("/estimates");
}

/**
 * Marks an invoice unpaid, paid, void (final) or uncollectible. Void and uncollectible
 * need a reason and a date. Invoices are never deleted.
 */
export async function changeInvoiceStatus(
  invoiceId: string,
  _prev: InvoiceFormState,
  formData: FormData
): Promise<InvoiceFormState> {
  const { data: current, error: loadError } = await supabase
    .from("invoices")
    .select("status, client_id, document_type")
    .eq("id", invoiceId)
    .maybeSingle();
  if (loadError) return failed(loadError.message);
  if (!current) return failed("This invoice no longer exists.");
  if (current.document_type !== "invoice") return failed("This is an estimate, not an invoice.");

  const parsed = parseStatusChangeForm(formData, current.status);
  if (!parsed.ok) return failed(parsed.error);

  // Only if nobody changed it meanwhile, so a void can't be overwritten.
  const { data, error } = await supabase
    .from("invoices")
    .update(parsed.value)
    .eq("id", invoiceId)
    .eq("status", current.status)
    .select("id")
    .maybeSingle();
  if (error) return failed(error.message);
  if (!data) return failed("This invoice was just changed. Reload the page.");

  revalidateInvoice(invoiceId, [current.client_id]);
  return SAVED;
}

export async function addLineItem(
  invoiceId: string,
  _prev: InvoiceFormState,
  formData: FormData
): Promise<InvoiceFormState> {
  const found = await editableInvoice(invoiceId);
  if ("error" in found) return failed(found.error);
  const parsed = parseLineItemForm(formData);
  if (!parsed.ok) return failed(parsed.error);

  const { error } = await supabase
    .from("invoice_line_items")
    .insert({ invoice_id: invoiceId, ...parsed.value });
  if (error) return failed(error.message);

  revalidateLines(invoiceId);
  return SAVED;
}

export async function updateLineItem(
  invoiceId: string,
  lineItemId: string,
  _prev: InvoiceFormState,
  formData: FormData
): Promise<InvoiceFormState> {
  const found = await editableInvoice(invoiceId);
  if ("error" in found) return failed(found.error);
  const parsed = parseLineItemForm(formData);
  if (!parsed.ok) return failed(parsed.error);

  const { data, error } = await supabase
    .from("invoice_line_items")
    .update(parsed.value)
    .eq("id", lineItemId)
    .eq("invoice_id", invoiceId)
    .select("id")
    .maybeSingle();
  if (error) return failed(error.message);
  if (!data) return failed("This line no longer exists. Reload the page.");

  revalidateLines(invoiceId);
  return SAVED;
}

/** Removes a line from this invoice only (a line of another invoice is left alone: G5). */
export async function deleteLineItem(invoiceId: string, lineItemId: string) {
  const found = await editableInvoice(invoiceId);
  if ("error" in found) throw new Error(found.error);

  const { error } = await supabase
    .from("invoice_line_items")
    .delete()
    .eq("id", lineItemId)
    .eq("invoice_id", invoiceId);

  if (error) throw new Error(error.message);

  revalidateLines(invoiceId);
}
