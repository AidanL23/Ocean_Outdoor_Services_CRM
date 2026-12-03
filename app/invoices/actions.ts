"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { supabase } from "@/lib/supabase/server";
import { isInvoiceLocked, DRAFT_INVOICE_STATUS, type InvoiceStatus } from "@/lib/invoices/status";
import { isMonthKey } from "@/lib/invoices/maintenance";
import { draftMaintenance, type DraftResult } from "@/lib/invoices/draft-maintenance";
import { plural } from "@/lib/utils";
import { getCompanySettings } from "@/lib/settings";
import { parseLineItemForm, parseNewInvoiceForm, parseStatusChangeForm } from "@/lib/invoices/input";
import { addDays, formatMonth, monthKey } from "@/lib/agreements/schedule";
import { followDueDate } from "@/lib/documents/due-date";
import { calendarDate } from "@/lib/contact/last-contact";
import { APP_TIME_ZONE } from "@/lib/time-zone";

/** Result of an invoice form: an error to show, or saved. */
export type InvoiceFormState = { error: string | null; saved?: boolean };

const SAVED: InvoiceFormState = { error: null, saved: true };
const failed = (error: string): InvoiceFormState => ({ error });

/**
 * A new invoice for a client and, optionally, one of their projects; then opens its edit page.
 * The database numbers it after its project (P1087, P1087-2, ...). One with no project is a
 * maintenance invoice: a draft that gets its M number when finalised (migration 010). Its
 * client and project can't change afterwards, so its number never does. It starts dated today, due after the days in settings, with the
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
      status: (invoice.job_id ? "unpaid" : DRAFT_INVOICE_STATUS) satisfies InvoiceStatus,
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
 * need a reason and a date. A finalised invoice is never deleted (a draft can be).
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

/**
 * Finalises a draft: it becomes unpaid and dated today, and the database gives it the next M
 * number. The due date moves with the date, unless it was set by hand (or left blank).
 */
export async function finaliseInvoice(invoiceId: string): Promise<InvoiceFormState> {
  const { count, error: countError } = await supabase
    .from("invoice_line_items")
    .select("id", { count: "exact", head: true })
    .eq("invoice_id", invoiceId);
  if (countError) return failed(countError.message);
  if (!count) return failed("This draft has no lines. Add one, or delete the draft.");

  const settings = await getCompanySettings();
  const today = calendarDate(new Date(), APP_TIME_ZONE);
  const { data: draft, error: draftError } = await supabase
    .from("invoices")
    .select("invoice_date, due_date")
    .eq("id", invoiceId)
    .maybeSingle();
  if (draftError) return failed(draftError.message);
  if (!draft) return failed("This invoice no longer exists.");
  const due = draft.due_date && followDueDate(draft.invoice_date, today, draft.due_date, settings.invoice_due_days);
  if (due && due < today) return failed("The due date is before today. Change it on Edit, then finalise.");

  const { data, error } = await supabase
    .from("invoices")
    .update({
      status: "unpaid" satisfies InvoiceStatus,
      invoice_date: today,
      due_date: due,
    })
    .eq("id", invoiceId)
    .eq("document_type", "invoice")
    .eq("status", DRAFT_INVOICE_STATUS)
    .select("client_id")
    .maybeSingle();
  if (error) return failed(error.message);
  if (!data) return failed("This invoice isn't a draft any more. Reload the page.");

  revalidateInvoice(invoiceId, [data.client_id]);
  return SAVED;
}

/** Deletes a draft with its lines, so what it billed can be drafted again. Then opens the list. */
export async function deleteDraftInvoice(invoiceId: string) {
  const { data, error } = await supabase
    .from("invoices")
    .delete()
    .eq("id", invoiceId)
    .eq("document_type", "invoice")
    .eq("status", DRAFT_INVOICE_STATUS)
    .select("client_id")
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) throw new Error("Only a draft invoice can be deleted.");
  revalidateInvoice(invoiceId, [data.client_id]);
  redirect("/invoices");
}

export type DraftMonthState = { error: string | null; message?: string };

/** "Draft maintenance invoices": one draft per client with something unbilled in the month. */
export async function draftMaintenanceInvoices(_prev: DraftMonthState, formData: FormData): Promise<DraftMonthState> {
  const month = String(formData.get("month") ?? "");
  if (!isMonthKey(month)) return { error: "Choose a month." };
  if (month > monthKey(calendarDate(new Date(), APP_TIME_ZONE))) return { error: "That month hasn't started yet." };

  let result: DraftResult;
  try {
    result = await draftMaintenance(month);
  } catch (e) {
    // Some clients may have been drafted before the failure; running again adds the rest.
    revalidatePath("/invoices");
    return { error: `Couldn't draft the invoices: ${e instanceof Error ? e.message : String(e)}` };
  }

  revalidatePath("/");
  revalidatePath("/invoices");
  for (const id of result.invoiceIds) revalidatePath(`/invoices/${id}`);
  for (const id of result.clientIds) revalidatePath(`/clients/${id}`);
  if (result.added === 0) return { error: null, message: `Nothing new to bill for ${formatMonth(month)}.` };
  const updated = result.invoiceIds.length - result.created;
  const drafts = [
    result.created > 0 && plural(result.created, "new draft"),
    updated > 0 && `${plural(updated, "draft")} added to`,
  ].filter(Boolean);
  return { error: null, message: `${formatMonth(month)}: ${drafts.join(", ")}, ${plural(result.added, "line")} in all.` };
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
