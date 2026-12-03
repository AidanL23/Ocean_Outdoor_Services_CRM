// What a month's maintenance invoices bill (Phase 7). Pure, unit tested in
// maintenance.test.ts. Leaving out what is already billed is the database's job
// (add_to_maintenance_draft, migration 010).

import type { AgreementStatus, VisitStatus } from "@/lib/agreements/constants";
import { formatMonth, isYmd, monthKey } from "@/lib/agreements/schedule";
import { splitAddress } from "./format";

export type BillableAgreement = {
  id: string;
  clientId: string;
  serviceType: string;
  address: string | null;
  billingType: string;
  status: string;
  startDate: string;
  billingMonths: number | null;
  monthlyPrice: number | null;
  /** The day it was ended, or null. */
  endedOn: string | null;
  visits: { id: string; date: string; status: string; price: number }[];
  extras: { id: string; date: string; description: string; price: number }[];
};

/** A line to bill: exactly one of agreement_id (a flat month), visit_id or extra_id is set. */
export type MaintenanceLine = {
  agreement_id: string | null;
  visit_id: string | null;
  extra_id: string | null;
  line_date: string | null;
  description: string;
  price: number;
};

/** "2026-10" as typed in a month field. */
export function isMonthKey(value: unknown): value is string {
  return typeof value === "string" && isYmd(`${value}-01`);
}

export function previousMonth(today: string): string {
  const [y, m] = today.split("-").map(Number);
  return new Date(Date.UTC(y, m - 2, 1)).toISOString().slice(0, 7);
}

const monthIndex = (month: string) => {
  const [y, m] = month.split("-").map(Number);
  return y * 12 + (m - 1);
};

/**
 * Whether a flat-monthly agreement charges for this month: one of the first `billingMonths`
 * calendar months from its start month, so the total billed is the monthly price times the
 * billing months. An ended agreement charges nothing after the month it ended in.
 */
export function billsMonth(
  a: Pick<BillableAgreement, "billingType" | "startDate" | "billingMonths" | "monthlyPrice" | "endedOn">,
  month: string
): boolean {
  if (a.billingType !== "flat_monthly" || a.billingMonths === null || a.monthlyPrice === null) return false;
  const offset = monthIndex(month) - monthIndex(monthKey(a.startDate));
  if (offset < 0 || offset >= a.billingMonths) return false;
  return a.endedOn === null || month <= monthKey(a.endedOn);
}

/**
 * The lines for a month, by client: each flat-monthly agreement's charge, each visit marked
 * done on a per-visit agreement, and each extra dated in the month and not after today.
 * Drafts bill nothing. The property is named only when a client's lines cover more than one.
 */
export function maintenanceLines(
  agreements: readonly BillableAgreement[],
  month: string,
  today: string
): Map<string, MaintenanceLine[]> {
  const byClient = new Map<string, BillableAgreement[]>();
  for (const a of agreements) {
    if (a.status === ("draft" satisfies AgreementStatus)) continue;
    byClient.set(a.clientId, [...(byClient.get(a.clientId) ?? []), a]);
  }

  const result = new Map<string, MaintenanceLine[]>();
  for (const [clientId, list] of byClient) {
    // Only agreements with something to bill count.
    const billing = list.filter((a) => agreementLines(a, month, today, false).length > 0);
    const manyProperties = new Set(billing.map((a) => a.address ?? "")).size > 1;
    const lines = [...list]
      .sort((a, b) => a.serviceType.localeCompare(b.serviceType) || a.startDate.localeCompare(b.startDate))
      .flatMap((a) => agreementLines(a, month, today, manyProperties));
    if (lines.length > 0) result.set(clientId, lines);
  }
  return result;
}

/**
 * The one address the agreements behind an invoice's lines share, or null if they differ or
 * there is none. A maintenance invoice is addressed to it.
 */
export function sharedAddress(addresses: readonly (string | null)[]): string | null {
  const distinct = new Set(addresses);
  return distinct.size === 1 ? [...distinct][0] : null;
}

function agreementLines(a: BillableAgreement, month: string, today: string, nameProperty: boolean): MaintenanceLine[] {
  const place = nameProperty ? splitAddress(a.address).line1 : "";
  const at = (text: string) => (place ? `${text} (${place})` : text);
  const line = (fields: Partial<MaintenanceLine> & Pick<MaintenanceLine, "description" | "price">) => ({
    agreement_id: null,
    visit_id: null,
    extra_id: null,
    line_date: null,
    ...fields,
  });
  const inMonth = <T extends { date: string }>(items: readonly T[]) =>
    items.filter((i) => monthKey(i.date) === month).sort((x, y) => x.date.localeCompare(y.date));

  const lines: MaintenanceLine[] = [];
  if (billsMonth(a, month)) {
    lines.push(
      line({ agreement_id: a.id, description: at(`${a.serviceType} - ${formatMonth(month)}`), price: a.monthlyPrice! })
    );
  }
  if (a.billingType === "per_visit") {
    for (const v of inMonth(a.visits)) {
      if (v.status !== ("done" satisfies VisitStatus)) continue;
      lines.push(line({ visit_id: v.id, line_date: v.date, description: at(`${a.serviceType} visit`), price: v.price }));
    }
  }
  for (const e of inMonth(a.extras)) {
    if (e.date > today) continue;
    lines.push(line({ extra_id: e.id, line_date: e.date, description: at(e.description), price: e.price }));
  }
  return lines;
}
