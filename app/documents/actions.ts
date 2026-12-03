"use server";

// Estimates and invoices (Phase 6a): creating an estimate, editing a document's details and
// wording, estimate status, payments, creating an invoice from an estimate, saving a PDF as
// sent, and deleting an estimate. Line items and invoice statuses are in app/invoices/actions.ts.

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { supabase } from "@/lib/supabase/server";
import { getCompanySettings } from "@/lib/settings";
import { addDays } from "@/lib/agreements/schedule";
import { calendarDate } from "@/lib/contact/last-contact";
import { APP_TIME_ZONE } from "@/lib/time-zone";
import { isInvoiceLocked, isDocumentType, DRAFT_ESTIMATE_STATUS, DRAFT_INVOICE_STATUS } from "@/lib/invoices/status";
import { parseDocumentDetailsForm, parseEstimateStatusForm, parsePaymentForm } from "@/lib/documents/input";
import { documentPath } from "@/lib/documents/paths";
import { loadDocument } from "@/lib/documents/load";
import { htmlToPdf } from "@/lib/documents/pdf";
import { DOCUMENTS_BUCKET } from "@/lib/documents/storage";

export type DocumentFormState = { error: string | null; saved?: boolean };

const SAVED: DocumentFormState = { error: null, saved: true };
const failed = (error: string): DocumentFormState => ({ error });

type DocumentRef = { id: string; document_type: string; status: string; client_id: string; job_id: string | null };

async function findDocument(id: string): Promise<DocumentRef | { error: string }> {
  const { data, error } = await supabase
    .from("invoices")
    .select("id, document_type, status, client_id, job_id")
    .eq("id", id)
    .maybeSingle();
  if (error) return { error: error.message };
  if (!data) return { error: "This document no longer exists." };
  return data;
}

const isDraftInvoice = (doc: DocumentRef) => doc.document_type === "invoice" && doc.status === DRAFT_INVOICE_STATUS;

/** Like findDocument, but a void invoice can't be changed. */
async function editableDocument(id: string): Promise<DocumentRef | { error: string }> {
  const doc = await findDocument(id);
  if ("error" in doc) return doc;
  if (isInvoiceLocked(doc.status)) return { error: "This invoice is void, so it can't be changed." };
  return doc;
}

function revalidateDocument(doc: Pick<DocumentRef, "id" | "document_type" | "client_id" | "job_id">) {
  revalidatePath("/");
  revalidatePath("/invoices");
  revalidatePath("/estimates");
  revalidatePath(documentPath(doc.document_type, doc.id));
  revalidatePath(`/clients/${doc.client_id}`);
  if (doc.job_id) revalidatePath(`/projects/${doc.job_id}`);
}

const today = () => calendarDate(new Date(), APP_TIME_ZONE);

/**
 * A new draft estimate for a project, dated today and good for the days set in settings.
 * Its title and summary come from the project, its wording and tax rate from settings.
 * Numbered after the project by the database (P1087, then P1087-2). Opens it for editing.
 */
export async function createEstimate(jobId: string) {
  const [{ data: job, error }, settings] = await Promise.all([
    supabase.from("jobs").select("client_id, title, scope_of_work").eq("id", jobId).maybeSingle(),
    getCompanySettings(),
  ]);
  if (error) throw new Error(error.message);
  if (!job) throw new Error("This project no longer exists.");
  if (!job.client_id) throw new Error("This project has no client. Choose one on the project first.");

  const date = today();
  const { data, error: insertError } = await supabase
    .from("invoices")
    .insert({
      document_type: "estimate",
      status: DRAFT_ESTIMATE_STATUS,
      client_id: job.client_id,
      job_id: jobId,
      invoice_date: date,
      due_date: addDays(date, settings.estimate_valid_days),
      tax_rate: settings.default_tax_rate,
      title: job.title,
      summary: job.scope_of_work,
      allowance_text: settings.estimate_allowance_text,
      payment_terms_text: settings.estimate_payment_terms_text,
      approval_text: settings.estimate_approval_text,
      payment_method_text: settings.payment_instructions || null,
    })
    .select("id")
    .single();
  if (insertError) throw new Error(insertError.message);

  revalidateDocument({ id: data.id, document_type: "estimate", client_id: job.client_id, job_id: jobId });
  redirect(`/estimates/${data.id}/edit`);
}

/** Saves a document's details and wording (not its client, project or number). Not on a void invoice. */
export async function updateDocument(id: string, _prev: DocumentFormState, formData: FormData): Promise<DocumentFormState> {
  const doc = await editableDocument(id);
  if ("error" in doc) return failed(doc.error);
  if (!isDocumentType(doc.document_type)) return failed("Unknown document type.");
  const parsed = parseDocumentDetailsForm(formData, doc.document_type);
  if (!parsed.ok) return failed(parsed.error);

  // Only if its status didn't change meanwhile, so a just-voided invoice isn't edited.
  const { data, error } = await supabase
    .from("invoices")
    .update(parsed.value)
    .eq("id", id)
    .eq("status", doc.status)
    .select("id")
    .maybeSingle();
  if (error) return failed(error.message);
  if (!data) return failed("This document was just changed. Reload the page.");

  revalidateDocument(doc);
  redirect(documentPath(doc.document_type, id));
}

/** Draft, sent, accepted, declined or expired: any change is allowed. */
export async function changeEstimateStatus(
  id: string,
  _prev: DocumentFormState,
  formData: FormData
): Promise<DocumentFormState> {
  const doc = await findDocument(id);
  if ("error" in doc) return failed(doc.error);
  if (doc.document_type !== "estimate") return failed("This isn't an estimate.");
  const parsed = parseEstimateStatusForm(formData, doc.status);
  if (!parsed.ok) return failed(parsed.error);

  const { data, error } = await supabase
    .from("invoices")
    .update({ status: parsed.value })
    .eq("id", id)
    .eq("status", doc.status)
    .select("id")
    .maybeSingle();
  if (error) return failed(error.message);
  if (!data) return failed("This estimate was just changed. Reload the page.");

  revalidateDocument(doc);
  return SAVED;
}

/** A payment. On an estimate it's a deposit, which moves to the invoice created from it. */
export async function addPayment(id: string, _prev: DocumentFormState, formData: FormData): Promise<DocumentFormState> {
  const doc = await editableDocument(id);
  if ("error" in doc) return failed(doc.error);
  if (isDraftInvoice(doc)) return failed("This invoice is a draft. Finalise it before recording a payment.");
  const parsed = parsePaymentForm(formData);
  if (!parsed.ok) return failed(parsed.error);
  if (doc.document_type === "estimate") {
    // A deposit only moves to the invoice when the invoice is created, so none after that.
    const { count, error: countError } = await supabase
      .from("invoices")
      .select("id", { count: "exact", head: true })
      .eq("estimate_id", id);
    if (countError) return failed(countError.message);
    if (count) return failed("An invoice was already created from this estimate. Record the payment on the invoice.");
  }

  const { error } = await supabase
    .from("payments")
    .insert({ invoice_id: id, ...parsed.value, is_deposit: doc.document_type === "estimate" });
  if (error) return failed(error.message);

  revalidateDocument(doc);
  return SAVED;
}

/** Removes a payment entered by mistake. Not on a void invoice. */
export async function deletePayment(id: string, paymentId: string) {
  const doc = await editableDocument(id);
  if ("error" in doc) throw new Error(doc.error);
  const { error } = await supabase.from("payments").delete().eq("id", paymentId).eq("invoice_id", id);
  if (error) throw new Error(error.message);
  revalidateDocument(doc);
}

/**
 * An invoice from an estimate, dated today and due the days set in settings. The database
 * copies the title, summary and lines, moves the deposit to the invoice and marks the
 * estimate accepted (migration 008). Opens the invoice.
 */
export async function createInvoiceFromEstimate(estimateId: string) {
  const settings = await getCompanySettings();
  const date = today();
  const { data: invoiceId, error } = await supabase.rpc("create_invoice_from_estimate", {
    p_estimate_id: estimateId,
    p_invoice_date: date,
    p_due_date: addDays(date, settings.invoice_due_days),
  });
  if (error) throw new Error(error.message);

  const doc = await findDocument(invoiceId);
  if (!("error" in doc)) revalidateDocument(doc);
  revalidatePath(`/estimates/${estimateId}`);
  redirect(`/invoices/${invoiceId}`);
}

/**
 * Saves the document's PDF as it is now, as the copy that was sent: stored in the private
 * "documents" bucket and listed on the client and project pages. A draft estimate becomes sent.
 */
export async function saveSentCopy(id: string): Promise<DocumentFormState> {
  const doc = await findDocument(id);
  if ("error" in doc) return failed(doc.error);
  if (isDraftInvoice(doc)) return failed("This invoice is a draft. Finalise it first.");
  const loaded = await loadDocument(id);
  if (!loaded) return failed("This document no longer exists.");

  let pdf: Buffer;
  try {
    pdf = await htmlToPdf(loaded.html);
  } catch (e) {
    return failed(`The PDF couldn't be made: ${e instanceof Error ? e.message : String(e)}`);
  }

  const path = `${id}/${crypto.randomUUID()}.pdf`;
  const { error: uploadError } = await supabase.storage
    .from(DOCUMENTS_BUCKET)
    .upload(path, pdf, { contentType: "application/pdf" });
  if (uploadError) return failed(uploadError.message);

  const { error } = await supabase
    .from("document_pdfs")
    .insert({ invoice_id: id, file_name: loaded.fileName, storage_path: path });
  if (error) {
    await supabase.storage.from(DOCUMENTS_BUCKET).remove([path]);
    return failed(error.message);
  }

  if (doc.document_type === "estimate" && doc.status === DRAFT_ESTIMATE_STATUS) {
    // Only if still a draft; a status changed meanwhile is kept.
    const { error: statusError } = await supabase
      .from("invoices")
      .update({ status: "sent" })
      .eq("id", id)
      .eq("status", DRAFT_ESTIMATE_STATUS);
    if (statusError) {
      revalidateDocument(doc);
      return failed(`The PDF was saved, but the estimate couldn't be marked sent: ${statusError.message}`);
    }
  }

  revalidateDocument(doc);
  return SAVED;
}

/**
 * Deletes an estimate with its lines and saved PDFs. Refused once it has a payment or an
 * invoice was created from it (decline it instead). Opens its project afterwards.
 */
export async function deleteEstimate(id: string) {
  const doc = await findDocument(id);
  if ("error" in doc) throw new Error(doc.error);
  const { data: files, error: filesError } = await supabase
    .from("document_pdfs")
    .select("storage_path")
    .eq("invoice_id", id);
  if (filesError) throw new Error(filesError.message);

  const { error } = await supabase.rpc("delete_estimate", { p_estimate_id: id });
  if (error) throw new Error(error.message);

  // Best effort: a leftover file is harmless (nothing links to it any more).
  if (files.length > 0) await supabase.storage.from(DOCUMENTS_BUCKET).remove(files.map((f) => f.storage_path));

  revalidateDocument(doc);
  redirect(doc.job_id ? `/projects/${doc.job_id}` : `/clients/${doc.client_id}`);
}
