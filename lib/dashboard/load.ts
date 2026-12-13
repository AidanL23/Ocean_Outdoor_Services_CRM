import "server-only";
import { supabase } from "@/lib/supabase/server";
import { getContactThresholds } from "@/lib/settings";
import { CONTACT_TRACKED_STATUSES, type ClientStatus } from "@/lib/clients/status";
import { CLOSED_JOB_STATUSES } from "@/lib/jobs/status";
import type { InvoiceStatus } from "@/lib/invoices/status";
import type { AgreementStatus, VisitStatus } from "@/lib/agreements/constants";
import { calendarDate } from "@/lib/contact/last-contact";
import { APP_TIME_ZONE } from "@/lib/time-zone";
import { dueForContact, lastVisitDay, unpaidSummary, visitSummary } from "./summary";

/**
 * Planned visits up to `lastDay`, past ones included, earliest first. Only those of active
 * agreements, and of ended ones up to the day they ended: that work may have been done and
 * needs marking to be billed, but visits after the end won't happen.
 */
async function plannedVisits(lastDay: string) {
  const read = (from: number, to: number) =>
    supabase
      .from("agreement_visits")
      .select(
        "id, agreement_id, visit_date, service_agreements!inner(client_id, billing_type, status, ended_on, clients(name), properties(address), service_types(name), agreement_schedule_parts(id))"
      )
      .eq("status", "planned" satisfies VisitStatus)
      .in("service_agreements.status", ["active", "ended"] satisfies AgreementStatus[])
      .lte("visit_date", lastDay)
      .order("visit_date")
      .order("id")
      .range(from, to);

  // Read in pages: the API returns at most 1,000 rows at a time.
  const PAGE = 1000;
  const rows: NonNullable<Awaited<ReturnType<typeof read>>["data"]> = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await read(from, from + PAGE - 1);
    if (error) throw new Error(error.message);
    rows.push(...data);
    if (data.length < PAGE) break;
  }
  return rows.filter(({ visit_date, service_agreements: a }) => {
    const active = a.status === ("active" satisfies AgreementStatus);
    return active || (a.ended_on !== null && visit_date <= a.ended_on);
  });
}

/** Everything the dashboard shows, as of `now`. */
export async function loadDashboard(now: Date) {
  const today = calendarDate(now, APP_TIME_ZONE);
  const [clients, lastContacts, thresholds, projects, invoices, visits] = await Promise.all([
    supabase.from("clients").select("id, name, phone, status").in("status", [...CONTACT_TRACKED_STATUSES]).order("name"),
    supabase.from("client_last_contact").select("client_id, last_contact_at"),
    getContactThresholds(),
    supabase
      .from("jobs")
      .select("id", { count: "exact", head: true })
      .not("status", "in", `(${CLOSED_JOB_STATUSES.join(",")})`),
    // Drafts and void or uncollectible invoices aren't counted.
    supabase
      .from("invoices")
      .select(
        "id, number, due_date, tax_rate, clients(name), invoice_line_items(qty, unit_price, discount_pct), payments(amount)"
      )
      .eq("document_type", "invoice")
      .eq("status", "unpaid" satisfies InvoiceStatus)
      .order("invoice_number"),
    plannedVisits(lastVisitDay(today)),
  ]);
  for (const r of [clients, lastContacts, projects, invoices]) if (r.error) throw new Error(r.error.message);

  const lastContactById = new Map(lastContacts.data!.map((r) => [r.client_id, r.last_contact_at]));
  const unpaid = unpaidSummary(
    invoices.data!.map((i) => ({
      id: i.id,
      number: i.number,
      clientName: i.clients?.name ?? "—",
      due_date: i.due_date,
      tax_rate: Number(i.tax_rate),
      lines: i.invoice_line_items.map((l) => ({
        qty: Number(l.qty),
        unit_price: Number(l.unit_price),
        discount_pct: Number(l.discount_pct),
      })),
      payments: i.payments.map((p) => ({ amount: Number(p.amount) })),
    })),
    today
  );

  return {
    today,
    thresholds,
    activeClients: clients.data!.filter((c) => c.status === ("active" satisfies ClientStatus)).length,
    activeProjects: projects.count ?? 0,
    contact: dueForContact(
      clients.data!.map((c) => ({ ...c, lastContactAt: lastContactById.get(c.id) ?? null })),
      thresholds,
      now,
      APP_TIME_ZONE
    ),
    unpaid,
    ...visitSummary(
      visits.map((v) => {
        const a = v.service_agreements;
        const onCall = a.billing_type === "per_visit" && a.agreement_schedule_parts.length === 0;
        return {
          id: v.id,
          date: v.visit_date,
          agreementId: v.agreement_id,
          clientId: a.client_id,
          clientName: a.clients?.name ?? "—",
          // "Lawn care, on call · 9 Birch Court, Fairview"
          what: [`${a.service_types?.name ?? "Visit"}${onCall ? ", on call" : ""}`, a.properties?.address]
            .filter(Boolean)
            .join(" · "),
        };
      }),
      today
    ),
  };
}
