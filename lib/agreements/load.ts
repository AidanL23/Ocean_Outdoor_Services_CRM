import "server-only";
import { supabase } from "@/lib/supabase/server";

/** Where something is billed: the invoice (a draft has no number yet). */
export type BilledOn = { invoiceId: string; number: string | null };

/**
 * What of an agreement is on an invoice, not counting void ones: by visit id, by extra id,
 * and by month ("2026-10") for a flat-monthly charge.
 */
export async function loadBilling(agreementId: string) {
  const columns = "billing_released, invoices(id, number)";
  const [visits, extras, months] = await Promise.all([
    supabase.from("agreement_visits").select(`id, invoice_line_items(${columns})`).eq("agreement_id", agreementId),
    supabase.from("agreement_extras").select(`id, invoice_line_items(${columns})`).eq("agreement_id", agreementId),
    supabase
      .from("invoice_line_items")
      .select("billing_month, invoices(id, number)")
      .eq("agreement_id", agreementId)
      .eq("billing_released", false),
  ]);
  for (const res of [visits, extras, months]) if (res.error) throw new Error(res.error.message);

  type Line = { billing_released: boolean; invoices: { id: string; number: string | null } | null };
  const byId = (rows: { id: string; invoice_line_items: Line[] }[]) =>
    new Map<string, BilledOn>(
      rows.flatMap((row) => {
        const line = row.invoice_line_items.find((l) => !l.billing_released);
        return line?.invoices ? [[row.id, { invoiceId: line.invoices.id, number: line.invoices.number }]] : [];
      })
    );
  return {
    visits: byId(visits.data ?? []),
    extras: byId(extras.data ?? []),
    months: new Map<string, BilledOn>(
      (months.data ?? []).flatMap((l) =>
        l.billing_month && l.invoices
          ? [[l.billing_month.slice(0, 7), { invoiceId: l.invoices.id, number: l.invoices.number }]]
          : []
      )
    ),
  };
}

/** An agreement with its client, property, type, parts (in order), visits and extras (by date) and tasks. */
export async function loadAgreement(id: string) {
  const [agreementRes, partsRes, visitsRes, tasksRes, extrasRes] = await Promise.all([
    supabase
      .from("service_agreements")
      .select("*, clients(id, name), properties(id, address), service_types(id, name)")
      .eq("id", id)
      .maybeSingle(),
    supabase
      .from("agreement_schedule_parts")
      .select("id, start_date, end_date, interval_weeks, price_per_visit, sort_order")
      .eq("agreement_id", id)
      .order("sort_order"),
    supabase
      .from("agreement_visits")
      .select("id, visit_date, price, schedule_part_id, status, notes")
      .eq("agreement_id", id)
      .order("visit_date"),
    supabase
      .from("agreement_tasks")
      .select("task_id, service_tasks(name, sort_order)")
      .eq("agreement_id", id),
    supabase
      .from("agreement_extras")
      .select("id, visit_id, extra_date, description, price, notes")
      .eq("agreement_id", id)
      .order("extra_date")
      .order("created_at"),
  ]);

  for (const res of [agreementRes, partsRes, visitsRes, tasksRes, extrasRes]) {
    if (res.error) throw new Error(res.error.message);
  }
  if (!agreementRes.data) return null;

  const tasks = (tasksRes.data ?? [])
    .map((t) => ({ id: t.task_id, name: t.service_tasks?.name ?? "", sortOrder: t.service_tasks?.sort_order ?? 0 }))
    .sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name));

  return {
    agreement: agreementRes.data,
    parts: (partsRes.data ?? []).map((p) => ({ ...p, price_per_visit: Number(p.price_per_visit) })),
    visits: (visitsRes.data ?? []).map((v) => ({ ...v, price: Number(v.price) })),
    tasks,
    extras: (extrasRes.data ?? []).map((e) => ({ ...e, price: Number(e.price) })),
  };
}
