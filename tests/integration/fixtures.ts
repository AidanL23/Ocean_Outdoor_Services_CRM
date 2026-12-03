// Inserts test rows straight into the test database. Client names must come from
// setupTestData().name(...) so the rows are cleaned up after each test.
import { supabase } from "@/lib/supabase/server";

function ok<T>(result: { data: T; error: { message: string } | null }, what: string): NonNullable<T> {
  if (result.error || result.data === null || result.data === undefined) {
    throw new Error(`Couldn't create test ${what}: ${result.error?.message ?? "no row"}`);
  }
  return result.data;
}

export function form(fields: Record<string, string>) {
  const data = new FormData();
  for (const [k, v] of Object.entries(fields)) data.set(k, v);
  return data;
}

export async function makeClient(name: string) {
  return ok(await supabase.from("clients").insert({ name }).select("id").single(), "client").id;
}

export async function makeProperty(clientId: string, address = "1 Test St") {
  return ok(
    await supabase.from("properties").insert({ client_id: clientId, address }).select("id").single(),
    "property"
  ).id;
}

export async function makeJob(clientId: string, fields: { property_id?: string; status?: string } = {}) {
  return ok(
    await supabase
      .from("jobs")
      .insert({ client_id: clientId, title: "Test job", ...fields })
      .select("id")
      .single(),
    "job"
  ).id;
}

export async function makeNote(
  clientId: string,
  fields: { job_id?: string; contact_date?: string; content?: string } = {}
) {
  return ok(
    await supabase
      .from("activity_logs")
      .insert({ client_id: clientId, content: "Test note", ...fields })
      .select("id")
      .single(),
    "note"
  ).id;
}

export async function makeInvoice(clientId: string, fields: { job_id?: string; status?: string } = {}) {
  return ok(
    await supabase
      .from("invoices")
      .insert({ client_id: clientId, ...fields })
      .select("id")
      .single(),
    "invoice"
  ).id;
}

export async function makeLineItem(invoiceId: string, description = "Test line") {
  return ok(
    await supabase
      .from("invoice_line_items")
      .insert({ invoice_id: invoiceId, description, qty: 1, unit_price: 100 })
      .select("id")
      .single(),
    "line item"
  ).id;
}

/** A per-visit (on call) agreement with one planned visit. */
export async function makeAgreement(
  clientId: string,
  fields: { status?: string; property_id?: string } = {}
) {
  const type = ok(
    await supabase.from("service_types").select("id").limit(1).single(),
    "service type (run migration 003 on the test project)"
  );
  const agreementId = ok(
    await supabase
      .from("service_agreements")
      .insert({
        client_id: clientId,
        service_type_id: type.id,
        billing_type: "per_visit",
        status: "active",
        start_date: "2026-01-01",
        end_date: "2026-12-31",
        price_per_visit: 40,
        ...fields,
      })
      .select("id")
      .single(),
    "agreement"
  ).id;
  const visitId = ok(
    await supabase
      .from("agreement_visits")
      .insert({ agreement_id: agreementId, visit_date: "2026-05-01", price: 40 })
      .select("id")
      .single(),
    "visit"
  ).id;
  return { agreementId, visitId };
}

export async function makeExtra(agreementId: string) {
  return ok(
    await supabase
      .from("agreement_extras")
      .insert({ agreement_id: agreementId, extra_date: "2026-05-01", description: "Hedge trimming", price: 25 })
      .select("id")
      .single(),
    "extra"
  ).id;
}

/** The row, or null if it's gone. */
export async function findRow(
  table: "clients" | "properties" | "jobs" | "activity_logs" | "invoices" | "invoice_line_items" | "service_agreements" | "agreement_visits" | "agreement_contracts",
  id: string
) {
  const { data, error } = await supabase.from(table).select("*").eq("id", id).maybeSingle();
  if (error) throw new Error(error.message);
  return data as Record<string, unknown> | null;
}

export async function lastContact(clientId: string): Promise<string | null> {
  const { data, error } = await supabase
    .from("client_last_contact")
    .select("last_contact_at")
    .eq("client_id", clientId)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return data?.last_contact_at ?? null;
}
