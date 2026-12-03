"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { supabase } from "@/lib/supabase/server";
import { removeStoredPdfs, storedPdfPaths } from "@/lib/documents/cleanup";
import {
  ARCHIVED_JOB_STATUS,
  DEFAULT_JOB_STATUS,
  UNARCHIVED_JOB_STATUS,
  parseJobStatus,
} from "@/lib/jobs/status";

/** Throws unless the property is one of the client's (or none is chosen). */
async function checkProperty(propertyId: string | null, clientId: string | null) {
  if (!propertyId) return;
  const { data, error } = clientId
    ? await supabase.from("properties").select("id").eq("id", propertyId).eq("client_id", clientId).maybeSingle()
    : { data: null, error: null };
  if (error) throw new Error(error.message);
  if (!data) throw new Error("Choose one of this client's properties.");
}

export async function createJob(formData: FormData) {
  const title = String(formData.get("title") ?? "").trim();
  const clientId = String(formData.get("client_id") ?? "");
  const propertyId = String(formData.get("property_id") ?? "") || null;
  const status = parseJobStatus(formData.get("status") ?? DEFAULT_JOB_STATUS);
  const scopeOfWork = String(formData.get("scope_of_work") ?? "").trim() || null;

  if (!title) throw new Error("Title is required");
  if (!clientId) throw new Error("Client is required");
  await checkProperty(propertyId, clientId);

  const { data, error } = await supabase
    .from("jobs")
    .insert({
      title,
      client_id: clientId,
      property_id: propertyId,
      status,
      scope_of_work: scopeOfWork,
    })
    .select("id")
    .single();

  if (error) throw new Error(error.message);

  revalidatePath("/projects");
  revalidatePath(`/clients/${clientId}`);
  redirect(`/projects/${data.id}`);
}

export async function updateJob(jobId: string, formData: FormData) {
  const title = String(formData.get("title") ?? "").trim();
  const propertyId = String(formData.get("property_id") ?? "") || null;
  const status = parseJobStatus(formData.get("status") ?? DEFAULT_JOB_STATUS);
  const scopeOfWork = String(formData.get("scope_of_work") ?? "").trim() || null;

  if (!title) throw new Error("Title is required");

  const { data: job, error: jobError } = await supabase.from("jobs").select("client_id").eq("id", jobId).single();
  if (jobError) throw new Error(jobError.message);
  await checkProperty(propertyId, job.client_id);

  const { data, error } = await supabase
    .from("jobs")
    .update({
      title,
      property_id: propertyId,
      status,
      scope_of_work: scopeOfWork,
    })
    .eq("id", jobId)
    .select("client_id")
    .single();

  if (error) throw new Error(error.message);

  revalidateJob(jobId, data.client_id);
  redirect(`/projects/${jobId}`);
}

/** Hides a job from the jobs list. It stays on the client page and in invoice history. */
export async function archiveJob(jobId: string) {
  await setArchived(jobId, ARCHIVED_JOB_STATUS);
}

/** Puts an archived job back on the jobs list, as Completed. */
export async function unarchiveJob(jobId: string) {
  await setArchived(jobId, UNARCHIVED_JOB_STATUS);
}

async function setArchived(jobId: string, status: typeof ARCHIVED_JOB_STATUS | typeof UNARCHIVED_JOB_STATUS) {
  let query = supabase.from("jobs").update({ status }).eq("id", jobId);
  // Unarchive only moves an archived job, so it can't overwrite another status.
  if (status === UNARCHIVED_JOB_STATUS) query = query.eq("status", ARCHIVED_JOB_STATUS);
  const { data, error } = await query.select("client_id").maybeSingle();

  if (error) throw new Error(error.message);
  if (data) revalidateJob(jobId, data.client_id);
}

/**
 * Deletes a job with its estimates; its notes stay on the client. Refused if an invoice
 * uses it, or an estimate has a payment (archive it instead). Opens the client afterwards.
 */
export async function deleteJob(jobId: string) {
  const pdfs = await storedPdfPaths({ jobId });
  const { data: clientId, error } = await supabase.rpc("delete_job", { p_job_id: jobId });
  if (error) throw new Error(error.message);
  await removeStoredPdfs(pdfs);

  revalidatePath("/");
  revalidatePath("/projects");
  if (clientId) {
    revalidatePath(`/clients/${clientId}`);
    redirect(`/clients/${clientId}`);
  }
  redirect("/projects");
}

function revalidateJob(jobId: string, clientId: string | null) {
  revalidatePath("/");
  revalidatePath("/projects");
  revalidatePath(`/projects/${jobId}`);
  if (clientId) revalidatePath(`/clients/${clientId}`);
}
