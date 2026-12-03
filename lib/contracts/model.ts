// What a maintenance contract shows, worked out from its agreement, its wording and the
// company settings (Phase 6b), following Robbie's 702 Orange St contract. Pure, unit tested
// in model.test.ts; render.ts turns it into HTML, and load.ts (server only) reads the rows.

import { formatDate, groupByMonth, visitTotal } from "@/lib/agreements/schedule";
import { splitAddress } from "@/lib/invoices/format";
import { formatMoney } from "@/lib/documents/totals";
import type { Company } from "@/lib/documents/model";
import { fillWording } from "@/lib/documents/wording";
import { safeFileName } from "@/lib/documents/file-name";
import { calendarYears, yearCalendar, type CalendarYear } from "./calendar";
import { textBlocks, type ContractPlaceholder, type ContractWording, type TextBlock } from "./wording";

export type ContractAgreement = {
  billing_type: string;
  start_date: string;
  end_date: string;
  billing_months: number | null;
  /** The agreed monthly price (flat monthly agreements). */
  monthly_price: number | null;
  /** On-call agreements without a schedule. */
  price_per_visit: number | null;
  service_areas: string | null;
};

export type ContractPart = { start_date: string; end_date: string; interval_weeks: number };
export type ContractVisit = { visit_date: string; price: number; status: string };

export type ContractModel = {
  title: string;
  company: Company;
  overview: TextBlock[];
  objective: TextBlock[];
  pricing: {
    /** "Recurring Lawn Maintenance", then the tasks and service areas as "-…" lines. */
    serviceTitle: string;
    serviceLines: string[];
    timelineLines: string[];
    /** The price column: "$65 Per Visit", "For 18 Visits". */
    priceLines: string[];
    /** The total row's right cell: "Total:", "$1,170", "Divided by 8 months:", "$146 per month". */
    totalLines: string[];
  };
  billing: TextBlock[];
  additionalServices: TextBlock[];
  petWaste: TextBlock[];
  /** "March 1, 2026 – October 31, 2026" */
  term: string;
  signer: string;
  contact: string[];
  footer: string[];
  calendars: CalendarYear[];
  calendarNote: string;
};

function intervalPhrase(weeks: number): string {
  if (weeks === 1) return "Every week";
  if (weeks === 2) return "Every other week";
  return `Every ${weeks} weeks`;
}

function ordinal(day: number): string {
  const suffix = day % 100 >= 11 && day % 100 <= 13 ? "th" : (["th", "st", "nd", "rd"][day % 10] ?? "th");
  return `${day}${suffix}`;
}

const monthName = (ymd: string) => formatDate(ymd, { month: "long" });
const longDate = (ymd: string) => formatDate(ymd, { month: "long", day: "numeric", year: "numeric" });

/** "Tuesday March 3rd" */
function startPhrase(ymd: string): string {
  return `${formatDate(ymd, { weekday: "long" })} ${monthName(ymd)} ${ordinal(Number(ymd.slice(8, 10)))}`;
}

/** The timeline lines of the pricing table, from the schedule and the visits. */
export function timelineLines(parts: readonly ContractPart[], visits: readonly { date: string }[]): string[] {
  if (visits.length === 0) return ["-Visits are booked as needed."];
  const lines: string[] = [];
  const sorted = [...parts].sort((a, b) => (a.start_date < b.start_date ? -1 : 1));
  if (sorted.length === 1) {
    const p = sorted[0];
    const inPart = visits.filter((v) => v.date >= p.start_date && v.date <= p.end_date).map((v) => v.date);
    const last = inPart.length > 0 ? inPart[inPart.length - 1] : p.end_date;
    lines.push(`-${intervalPhrase(p.interval_weeks)} until the end of ${monthName(last)}`);
  } else {
    for (const p of sorted) {
      lines.push(`-${intervalPhrase(p.interval_weeks)} from ${formatDate(p.start_date, { month: "long", day: "numeric" })} to ${formatDate(p.end_date, { month: "long", day: "numeric" })}`);
    }
  }
  const months = groupByMonth(visits).map((g) => `${g.visits.length} in ${monthName(g.visits[0].date)}`);
  lines.push(`-Starting on ${startPhrase(visits[0].date)}: ${months.join(", ")}.`);
  const count = visits.length;
  lines.push(`-Total of ${count} ${count === 1 ? "service" : "services"}. See the schedule calendar on the last page.`);
  return lines;
}

/** The price column: each price per visit with how many visits are at it. */
export function priceLines(visits: readonly { price: number }[], pricePerVisit: number | null): string[] {
  if (visits.length === 0) return pricePerVisit === null ? [] : [`${formatMoney(pricePerVisit)} Per Visit`];
  const counts = new Map<number, number>();
  for (const v of visits) counts.set(v.price, (counts.get(v.price) ?? 0) + 1);
  return [...counts].flatMap(([price, count]) => [
    `${formatMoney(price)} Per Visit`,
    `For ${count} ${count === 1 ? "Visit" : "Visits"}`,
  ]);
}

/** The total row: total ÷ billing months = monthly price, or for per-visit billing the total of the planned visits. */
export function totalLines(agreement: ContractAgreement, visits: readonly { price: number }[]): string[] {
  const total = visitTotal(visits);
  if (agreement.billing_type === "flat_monthly" && agreement.billing_months && agreement.monthly_price !== null) {
    const months = agreement.billing_months;
    return [
      "Total:",
      formatMoney(total),
      `Divided by ${months} ${months === 1 ? "month" : "months"}:`,
      `${formatMoney(agreement.monthly_price)} per month`,
    ];
  }
  if (visits.length === 0) return ["Billed per visit"];
  return ["Total:", formatMoney(total), `For ${visits.length} ${visits.length === 1 ? "visit" : "visits"}, billed per visit`];
}

export function buildContractModel({
  agreement,
  serviceType,
  clientName,
  address,
  tasks,
  parts,
  visits,
  wording,
  company,
}: {
  agreement: ContractAgreement;
  serviceType: string;
  clientName: string;
  /** The property's address ("702 Orange St, Wilmington, NC"), or null. */
  address: string | null;
  tasks: readonly string[];
  parts: readonly ContractPart[];
  visits: readonly ContractVisit[];
  wording: ContractWording;
  company: Company;
}): ContractModel {
  // Skipped visits aren't part of what's offered.
  const shown = visits
    .filter((v) => v.status !== "skipped")
    .map((v) => ({ date: v.visit_date, price: v.price }))
    .sort((a, b) => (a.date < b.date ? -1 : 1));
  const street = splitAddress(address).line1;

  const values: Record<ContractPlaceholder, string> = {
    company_name: company.name,
    company_phone: company.phone,
    company_email: company.email,
    client_name: clientName,
    property: street,
    service_type: serviceType.toLowerCase(),
    start_date: longDate(agreement.start_date),
    end_date: longDate(agreement.end_date),
    visit_count: String(shown.length),
    total: formatMoney(visitTotal(shown)),
    monthly_price: agreement.monthly_price === null ? "" : formatMoney(agreement.monthly_price),
  };
  const fill = (text: string) => fillWording(text.trim(), values);
  const blocks = (text: string) => textBlocks(fill(text));
  const lines = (text: string) =>
    fill(text)
      .split("\n")
      .map((l) => l.trim())
      .filter(Boolean);

  const areas = agreement.service_areas?.trim();
  return {
    title: `Proposal for ${street || clientName}`,
    company,
    overview: blocks(wording.overview_text),
    objective: blocks(wording.objective_text),
    pricing: {
      serviceTitle: agreement.billing_type === "flat_monthly" ? `Recurring ${serviceType}` : serviceType,
      serviceLines: [...tasks.map((t) => `-${t}`), ...(areas ? [`-Service areas: ${areas}`] : [])],
      timelineLines: timelineLines(parts, shown),
      priceLines: priceLines(shown, agreement.price_per_visit),
      totalLines: totalLines(agreement, shown),
    },
    billing: blocks(wording.billing_text),
    additionalServices: blocks(wording.additional_services_text),
    petWaste: blocks(wording.pet_waste_text),
    term: `${longDate(agreement.start_date)} – ${longDate(agreement.end_date)}`,
    signer: `${clientName} - Home Owner`,
    contact: lines(wording.contact_text),
    footer: lines(wording.footer_text),
    calendars:
      shown.length > 0
        ? calendarYears(
            shown.map((v) => v.date),
            agreement.start_date,
            agreement.end_date
          ).map((year) => yearCalendar(year, new Set(shown.map((v) => v.date))))
        : [],
    calendarNote: fill(wording.calendar_note_text),
  };
}

/** "Maintenance Contract for 702 Orange St 2026 V1.pdf", as Robbie names them. */
export function contractFileName({
  address,
  clientName,
  startDate,
  version,
}: {
  address: string | null;
  clientName: string;
  startDate: string;
  version: number;
}): string {
  const where = splitAddress(address).line1 || clientName;
  return safeFileName(`Maintenance Contract for ${where} ${startDate.slice(0, 4)} V${version}`);
}
