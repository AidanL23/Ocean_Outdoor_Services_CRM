import "server-only";
import { supabase } from "@/lib/supabase/server";
import { DOCUMENTS_BUCKET } from "./storage";

/**
 * The stored PDF files of a client's or project's documents. Read before deleting the
 * client or project (whose estimates are deleted with it), so the files can be removed after.
 */
export async function storedPdfPaths(of: { clientId: string } | { jobId: string }): Promise<string[]> {
  const query = supabase.from("document_pdfs").select("storage_path, invoices!inner(client_id, job_id)");
  const { data, error } =
    "clientId" in of ? await query.eq("invoices.client_id", of.clientId) : await query.eq("invoices.job_id", of.jobId);
  if (error) throw new Error(error.message);
  return data.map((f) => f.storage_path);
}

/** Best effort: a leftover file is harmless (nothing links to it any more). */
export async function removeStoredPdfs(paths: string[]) {
  if (paths.length > 0) await supabase.storage.from(DOCUMENTS_BUCKET).remove(paths);
}
