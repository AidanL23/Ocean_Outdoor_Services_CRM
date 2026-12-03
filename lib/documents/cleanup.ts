import "server-only";
import { supabase } from "@/lib/supabase/server";
import { DOCUMENTS_BUCKET } from "./storage";

/**
 * The stored PDF files of a client's, project's or agreement's documents (a client's include
 * its agreements' contracts). Read before deleting the client, project or agreement (whose
 * documents are deleted with it), so the files can be removed after.
 */
export async function storedPdfPaths(
  of: { clientId: string } | { jobId: string } | { agreementId: string }
): Promise<string[]> {
  const contracts = supabase
    .from("document_pdfs")
    .select("storage_path, agreement_contracts!inner(agreement_id, service_agreements!inner(client_id))");
  if ("agreementId" in of) {
    const { data, error } = await contracts.eq("agreement_contracts.agreement_id", of.agreementId);
    if (error) throw new Error(error.message);
    return data.map((f) => f.storage_path);
  }

  const invoices = supabase.from("document_pdfs").select("storage_path, invoices!inner(client_id, job_id)");
  if ("jobId" in of) {
    const { data, error } = await invoices.eq("invoices.job_id", of.jobId);
    if (error) throw new Error(error.message);
    return data.map((f) => f.storage_path);
  }

  const [fromInvoices, fromContracts] = await Promise.all([
    invoices.eq("invoices.client_id", of.clientId),
    contracts.eq("agreement_contracts.service_agreements.client_id", of.clientId),
  ]);
  for (const r of [fromInvoices, fromContracts]) if (r.error) throw new Error(r.error.message);
  return [...fromInvoices.data!, ...fromContracts.data!].map((f) => f.storage_path);
}

/** Best effort: a leftover file is harmless (nothing links to it any more). */
export async function removeStoredPdfs(paths: string[]) {
  if (paths.length > 0) await supabase.storage.from(DOCUMENTS_BUCKET).remove(paths);
}
