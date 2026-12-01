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

/** What deleting a client would remove, or block it (invoices). For the confirmation. */
export async function clientUsage(clientId: string) {
  const [invoices, properties, jobs, notes, agreements] = await Promise.all([
    supabase.from("invoices").select("id", head).eq("client_id", clientId),
    supabase.from("properties").select("id", head).eq("client_id", clientId),
    supabase.from("jobs").select("id", head).eq("client_id", clientId),
    supabase.from("activity_logs").select("id", head).eq("client_id", clientId),
    supabase.from("service_agreements").select("id", head).eq("client_id", clientId),
  ]);
  return {
    invoices: count(invoices),
    properties: count(properties),
    jobs: count(jobs),
    notes: count(notes),
    agreements: count(agreements),
  };
}
