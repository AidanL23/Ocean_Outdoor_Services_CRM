"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { supabase } from "@/lib/supabase/server";
import { removeStoredPdfs, storedPdfPaths } from "@/lib/documents/cleanup";
import { DEFAULT_CLIENT_STATUS, parseClientStatus } from "@/lib/clients/status";
import { parseContactDateTime } from "@/lib/contact/last-contact";
import { APP_TIME_ZONE } from "@/lib/time-zone";
import { propertyUsage } from "@/lib/clients/usage";

export async function createClient(formData: FormData) {
  const name = String(formData.get("name") ?? "").trim();
  const phone = String(formData.get("phone") ?? "").trim() || null;
  const email = String(formData.get("email") ?? "").trim() || null;
  const status = parseClientStatus(formData.get("status") ?? DEFAULT_CLIENT_STATUS);

  if (!name) throw new Error("Name is required");

  const { data, error } = await supabase
    .from("clients")
    .insert({ name, phone, email, status })
    .select("id")
    .single();

  if (error) throw new Error(error.message);

  revalidatePath("/clients");
  redirect(`/clients/${data.id}`);
}

export async function updateClient(clientId: string, formData: FormData) {
  const name = String(formData.get("name") ?? "").trim();
  const phone = String(formData.get("phone") ?? "").trim() || null;
  const email = String(formData.get("email") ?? "").trim() || null;
  const status = parseClientStatus(formData.get("status"));

  if (!name) throw new Error("Name is required");

  const { error } = await supabase
    .from("clients")
    .update({ name, phone, email, status })
    .eq("id", clientId);

  if (error) throw new Error(error.message);

  revalidatePath("/clients");
  revalidatePath(`/clients/${clientId}`);
  redirect(`/clients/${clientId}`);
}

/**
 * Deletes a client with their properties, jobs, estimates, notes and agreements, in one
 * transaction. Refused if they have any invoice, or an estimate with a payment (set them
 * to Past client instead).
 */
export async function deleteClient(clientId: string) {
  const pdfs = await storedPdfPaths({ clientId });
  const { error } = await supabase.rpc("delete_client", { p_client_id: clientId });
  if (error) throw new Error(error.message);
  await removeStoredPdfs(pdfs);

  revalidatePath("/");
  revalidatePath("/clients");
  revalidatePath("/projects");
  redirect("/clients");
}

export async function addProperty(clientId: string, formData: FormData) {
  const address = String(formData.get("address") ?? "").trim();
  const siteInstructions =
    String(formData.get("site_instructions") ?? "").trim() || null;

  if (!address) throw new Error("Address is required");

  const { error } = await supabase.from("properties").insert({
    client_id: clientId,
    address,
    site_instructions: siteInstructions,
  });

  if (error) throw new Error(error.message);

  revalidatePath(`/clients/${clientId}`);
}

export async function updateProperty(propertyId: string, formData: FormData) {
  const address = String(formData.get("address") ?? "").trim();
  const siteInstructions =
    String(formData.get("site_instructions") ?? "").trim() || null;

  if (!address) throw new Error("Address is required");

  const { data, error } = await supabase
    .from("properties")
    .update({ address, site_instructions: siteInstructions })
    .eq("id", propertyId)
    .select("client_id")
    .single();

  if (error) throw new Error(error.message);

  revalidatePath(`/clients/${data.client_id}`);
  revalidatePath("/projects");
  redirect(`/clients/${data.client_id}`);
}

/** Deletes a property no job or agreement uses (the foreign keys refuse it otherwise). */
export async function deleteProperty(propertyId: string) {
  const usage = await propertyUsage(propertyId);
  if (usage.jobs > 0 || usage.agreements > 0) {
    throw new Error("A project or agreement uses this property, so it can't be deleted.");
  }

  const { data, error } = await supabase
    .from("properties")
    .delete()
    .eq("id", propertyId)
    .select("client_id")
    .single();

  if (error) throw new Error(error.message);

  revalidatePath(`/clients/${data.client_id}`);
  redirect(`/clients/${data.client_id}`);
}

export type NoteFormState = {
  error: string | null;
  /** What was submitted, so a rejected note isn't lost when the form resets. */
  values?: { content: string; author: string; contact_date: string };
};

export async function addActivityNote(
  clientId: string,
  jobId: string | null,
  _prev: NoteFormState,
  formData: FormData
): Promise<NoteFormState> {
  const values = {
    content: String(formData.get("content") ?? ""),
    author: String(formData.get("author") ?? ""),
    contact_date: String(formData.get("contact_date") ?? ""),
  };
  const content = values.content.trim();
  const author = values.author.trim() || null;

  if (!content) return { error: "Write a note before saving.", values };

  let contactDate: Date;
  try {
    contactDate = parseContactDateTime(
      formData.get("contact_date"),
      formData.get("contact_date_changed") === "1",
      new Date(),
      APP_TIME_ZONE
    );
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Invalid contact date", values };
  }

  const { error } = await supabase.from("activity_logs").insert({
    client_id: clientId,
    job_id: jobId,
    content,
    author,
    contact_date: contactDate.toISOString(),
  });

  if (error) return { error: `Couldn't save the note: ${error.message}`, values };

  revalidatePath("/clients");
  revalidatePath(`/clients/${clientId}`);
  if (jobId) revalidatePath(`/projects/${jobId}`);
  return { error: null };
}

/** Editing a note's text, author or contact date. Last Contact follows automatically. */
export async function updateActivityNote(
  noteId: string,
  _prev: NoteFormState,
  formData: FormData
): Promise<NoteFormState> {
  const values = {
    content: String(formData.get("content") ?? ""),
    author: String(formData.get("author") ?? ""),
    contact_date: String(formData.get("contact_date") ?? ""),
  };
  const content = values.content.trim();
  const author = values.author.trim() || null;

  if (!content) return { error: "A note can't be empty. Delete it instead.", values };

  let contactDate: Date;
  try {
    contactDate = parseContactDateTime(formData.get("contact_date"), true, new Date(), APP_TIME_ZONE);
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Invalid contact date", values };
  }

  const { data, error } = await supabase
    .from("activity_logs")
    .update({ content, author, contact_date: contactDate.toISOString() })
    .eq("id", noteId)
    .select("client_id, job_id")
    .maybeSingle();

  if (error) return { error: `Couldn't save the note: ${error.message}`, values };
  if (!data) return { error: "This note no longer exists. Reload the page.", values };

  revalidateNote(data);
  return { error: null };
}

export async function deleteActivityNote(noteId: string) {
  const { data, error } = await supabase
    .from("activity_logs")
    .delete()
    .eq("id", noteId)
    .select("client_id, job_id")
    .maybeSingle();

  if (error) throw new Error(error.message);
  if (data) revalidateNote(data);
}

function revalidateNote(note: { client_id: string | null; job_id: string | null }) {
  revalidatePath("/clients");
  if (note.client_id) revalidatePath(`/clients/${note.client_id}`);
  if (note.job_id) revalidatePath(`/projects/${note.job_id}`);
}
