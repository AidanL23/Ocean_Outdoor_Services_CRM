import "server-only";
import { supabase } from "@/lib/supabase/server";
import { getCompanySettings } from "@/lib/settings";
import { addDays, formatMonth } from "@/lib/agreements/schedule";
import { calendarDate } from "@/lib/contact/last-contact";
import { APP_TIME_ZONE } from "@/lib/time-zone";
import { maintenanceLines, type BillableAgreement } from "./maintenance";

export type DraftResult = { created: number; added: number; clientIds: string[]; invoiceIds: string[] };

/** The agreements to bill, with their visits and extras: all of them, or one client's. */
async function billableAgreements(clientId: string | null): Promise<BillableAgreement[]> {
  // Read in pages: the API returns at most 1,000 rows at a time.
  const PAGE = 1000;
  const result: BillableAgreement[] = [];
  for (let from = 0; ; from += PAGE) {
    let query = supabase
      .from("service_agreements")
      .select(
        "id, client_id, billing_type, status, start_date, billing_months, monthly_price, ended_on, service_types(name), properties(address), agreement_visits(id, visit_date, status, price), agreement_extras(id, extra_date, description, price)"
      )
      .neq("status", "draft")
      .order("id")
      .range(from, from + PAGE - 1);
    if (clientId) query = query.eq("client_id", clientId);
    const { data, error } = await query;
    if (error) throw new Error(error.message);
    for (const a of data) {
      result.push({
        id: a.id,
        clientId: a.client_id,
        serviceType: a.service_types?.name ?? "Maintenance",
        address: a.properties?.address ?? null,
        billingType: a.billing_type,
        status: a.status,
        startDate: a.start_date,
        billingMonths: a.billing_months,
        monthlyPrice: a.monthly_price === null ? null : Number(a.monthly_price),
        endedOn: a.ended_on,
        visits: a.agreement_visits.map((v) => ({ id: v.id, date: v.visit_date, status: v.status, price: Number(v.price) })),
        extras: a.agreement_extras.map((e) => ({
          id: e.id,
          date: e.extra_date,
          description: e.description,
          price: Number(e.price),
        })),
      });
    }
    if (data.length < PAGE) return result;
  }
}

/**
 * Adds what isn't billed yet for `month` ("2026-10") to each client's draft. With `create`,
 * a client with something to bill and no draft gets one; without it, only existing drafts
 * are topped up (something was just logged). One client only when `clientId` is given.
 */
export async function draftMaintenance(
  month: string,
  { clientId = null, create = true }: { clientId?: string | null; create?: boolean } = {}
): Promise<DraftResult> {
  const [agreements, settings] = await Promise.all([billableAgreements(clientId), getCompanySettings()]);
  const today = calendarDate(new Date(), APP_TIME_ZONE);
  const result: DraftResult = { created: 0, added: 0, clientIds: [], invoiceIds: [] };

  for (const [client, lines] of maintenanceLines(agreements, month, today)) {
    const { data, error } = await supabase.rpc("add_to_maintenance_draft", {
      p_client_id: client,
      p_month: `${month}-01`,
      p_invoice_date: today,
      p_due_date: addDays(today, settings.invoice_due_days),
      p_title: `${formatMonth(month)} maintenance`,
      p_lines: lines,
      p_create: create,
    });
    if (error) throw new Error(error.message);
    const done = data as { invoice_id: string | null; created: boolean; added: number };
    if (done.added === 0 || !done.invoice_id) continue;
    result.created += done.created ? 1 : 0;
    result.added += done.added;
    result.clientIds.push(client);
    result.invoiceIds.push(done.invoice_id);
  }
  return result;
}
