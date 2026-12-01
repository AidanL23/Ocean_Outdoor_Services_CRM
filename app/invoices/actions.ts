"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { supabase } from "@/lib/supabase/server";
import { isInvoiceLocked } from "@/lib/invoices/status";
import {
  parseInvoiceHeaderForm,
  parseLineItemForm,
  parseStatusChangeForm,
} from "@/lib/invoices/input";

/** Result of an invoice form: an error to show, or saved. */
export type InvoiceFormState = { error: string | null; saved?: boolean };

const SAVED: InvoiceFormState = { error: null, saved: true };
const failed = (error: string): InvoiceFormState => ({ error });

export async function createInvoice(formData: FormData) {
  const clientId = String(formData.get("client_id") ?? "");
  const jobId = String(formData.get("job_id") ?? "") || null;
  const invoiceDate = String(formData.get("invoice_date") ?? "") || undefined;
  const dueDate = String(formData.get("due_date") ?? "") || null;
  const message = String(formData.get("message") ?? "").trim() || null;
  const taxRate = Number(formData.get("tax_rate") ?? 0.07);

  if (!clientId) throw new Error("Client is required");
  if (jobId) await checkJobOfClient(jobId, clientId);

  const { data, error } = await supabase
    .from("invoices")
    .insert({
      client_id: clientId,
      job_id: jobId,
      invoice_date: invoiceDate,
      due_date: dueDate,
      message,
      tax_rate: taxRate,
    })
    .select("id")
    .single();

  if (error) throw new Error(error.message);

  revalidatePath("/invoices");
  revalidatePath(`/clients/${clientId}`);
  redirect(`/invoices/${data.id}`);
}

/** Throws unless the job belongs to the client: an invoice's job is one of its client's. */
async function checkJobOfClient(jobId: string, clientId: string) {
  const { data, error } = await supabase
    .from("jobs")
    .select("id")
    .eq("id", jobId)
    .eq("client_id", clientId)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) throw new Error("That job belongs to another client. Choose one of this client's jobs, or no job.");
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
  revalidatePath(`/invoices/${invoiceId}`);
  for (const id of new Set(clientIds)) if (id) revalidatePath(`/clients/${id}`);
}

/** Editing the header: client, job, dates, tax rate and message. Not on a void invoice. */
export async function updateInvoice(
  invoiceId: string,
  _prev: InvoiceFormState,
  formData: FormData
): Promise<InvoiceFormState> {
  const found = await editableInvoice(invoiceId);
  if ("error" in found) return failed(found.error);
  const parsed = parseInvoiceHeaderForm(formData);
  if (!parsed.ok) return failed(parsed.error);
  const header = parsed.value;

  if (header.job_id) {
    try {
      await checkJobOfClient(header.job_id, header.client_id);
    } catch (e) {
      return failed(e instanceof Error ? e.message : String(e));
    }
  }

  // Only if its status didn't change meanwhile, so a just-voided invoice isn't edited.
  const { data, error } = await supabase
    .from("invoices")
    .update(header)
    .eq("id", invoiceId)
    .eq("status", found.invoice.status)
    .select("id")
    .maybeSingle();
  if (error) return failed(error.message);
  if (!data) return failed("This invoice was just changed. Reload the page.");

  revalidateInvoice(invoiceId, [found.invoice.client_id, header.client_id]);
  redirect(`/invoices/${invoiceId}`);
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
    .select("status, client_id")
    .eq("id", invoiceId)
    .maybeSingle();
  if (loadError) return failed(loadError.message);
  if (!current) return failed("This invoice no longer exists.");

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

  revalidatePath(`/invoices/${invoiceId}`);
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

  revalidatePath(`/invoices/${invoiceId}`);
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

  revalidatePath(`/invoices/${invoiceId}`);
}
