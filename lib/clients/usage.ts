import "server-only";
import { supabase } from "@/lib/supabase/server";

function count(result: { count: number | null; error: { message: string } | null }) {
  if (result.error) throw new Error(result.error.message);
  return result.count ?? 0;
}

const head = { count: "exact", head: true } as const;

/** How many jobs and agreements use a property; it can only be deleted when both are 0. */
export async function propertyUsage(propertyId: string) {
  const [jobs, agreements] = await Promise.all([
    supabase.from("jobs").select("id", head).eq("property_id", propertyId),
    supabase.from("service_agreements").select("id", head).eq("property_id", propertyId),
  ]);
  return { jobs: count(jobs), agreements: count(agreements) };
}

/**
 * What deleting a client would remove, or block it (invoices, or a payment on an estimate:
 * migration 008's delete_client). For the confirmation.
 */
export async function clientUsage(clientId: string) {
  const [invoices, drafts, estimates, estimatePayments, properties, jobs, notes, agreements, contracts] = await Promise.all([
    supabase.from("invoices").select("id", head).eq("client_id", clientId).eq("document_type", "invoice"),
    supabase.from("invoices").select("id", head).eq("client_id", clientId).eq("document_type", "invoice").eq("status", "draft"),
    supabase.from("invoices").select("id", head).eq("client_id", clientId).eq("document_type", "estimate"),
    supabase.from("payments").select("id, invoices!inner(client_id)", head).eq("invoices.client_id", clientId),
    supabase.from("properties").select("id", head).eq("client_id", clientId),
    supabase.from("jobs").select("id", head).eq("client_id", clientId),
    supabase.from("activity_logs").select("id", head).eq("client_id", clientId),
    supabase.from("service_agreements").select("id", head).eq("client_id", clientId),
    supabase
      .from("agreement_contracts")
      .select("id, service_agreements!inner(client_id)", head)
      .eq("service_agreements.client_id", clientId),
  ]);
  return {
    invoices: count(invoices),
    // Included in invoices. A draft can be deleted, unlike the rest.
    drafts: count(drafts),
    estimates: count(estimates),
    // With no invoices, every payment is on an estimate.
    estimatePayments: count(estimatePayments),
    properties: count(properties),
    jobs: count(jobs),
    notes: count(notes),
    agreements: count(agreements),
    // Deleted with the agreements, with their saved PDFs.
    contracts: count(contracts),
  };
}
