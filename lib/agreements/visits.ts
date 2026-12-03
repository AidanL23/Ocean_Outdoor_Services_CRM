// Visits and extras on an agreement's page: parsing their forms and grouping them by
// month. Pure, unit tested in visits.test.ts.

import { isVisitStatus, type VisitStatus } from "./constants";
import { parseMoney } from "./input";
import { formatDate, formatMonth, isYmd, monthKey, visitTotal } from "./schedule";

type FormLike = { get(name: string): FormDataEntryValue | null };
type Parsed<T> = { ok: true; value: T } | { ok: false; error: string };
export type Term = { startDate: string; endDate: string };

const MAX_DESCRIPTION_LENGTH = 100;

const field = (form: FormLike, name: string) => String(form.get(name) ?? "").trim();

/** A date inside the agreement's term (visits and extras belong to that term). */
function parseDateInTerm(value: string, term: Term): Parsed<string> {
  if (!isYmd(value)) return { ok: false, error: "Enter a date." };
  if (value < term.startDate || value > term.endDate) {
    return {
      ok: false,
      error: `Pick a date from ${formatDate(term.startDate)} to ${formatDate(term.endDate)} (the agreement's dates). To go past them, edit the agreement first.`,
    };
  }
  return { ok: true, value };
}

/** Adding a visit or changing one's date and notes. */
export function parseVisitForm(form: FormLike, term: Term): Parsed<{ visit_date: string; notes: string | null }> {
  const date = parseDateInTerm(field(form, "visit_date"), term);
  if (!date.ok) return date;
  return { ok: true, value: { visit_date: date.value, notes: field(form, "notes") || null } };
}

/**
 * Whether a visit can take this status. A visit can't be marked done before its
 * date: if it was done early, move it to the day it was done first.
 */
export function checkVisitStatus(
  status: unknown,
  visitDate: string,
  today: string
): { ok: true; value: VisitStatus } | { ok: false; error: string } {
  if (!isVisitStatus(status)) return { ok: false, error: "Unknown visit status." };
  if (status === "done" && visitDate > today) {
    return {
      ok: false,
      error: `This visit is on ${formatDate(visitDate)}, which hasn't come yet. If it was done early, change its date first.`,
    };
  }
  return { ok: true, value: status };
}

export type ExtraFields = {
  description: string;
  price: number;
  notes: string | null;
  /** null when added at a visit: the extra takes the visit's date. */
  extra_date: string | null;
};

/**
 * Adding an extra. `term` is given for an extra added straight to the agreement, which
 * has its own date; an extra added at a visit (term null) takes the visit's date.
 */
export function parseExtraForm(form: FormLike, term: Term | null): Parsed<ExtraFields> {
  const description = field(form, "description");
  if (!description) return { ok: false, error: "Choose an extra or type what it is." };
  if (description.length > MAX_DESCRIPTION_LENGTH) {
    return { ok: false, error: `Keep the description under ${MAX_DESCRIPTION_LENGTH} characters.` };
  }
  const price = parseMoney(field(form, "price"));
  if (price === null) return { ok: false, error: "Enter the price, e.g. 20 or 20.50." };

  let extraDate: string | null = null;
  if (term) {
    const date = parseDateInTerm(field(form, "extra_date"), term);
    if (!date.ok) return date;
    extraDate = date.value;
  }
  return { ok: true, value: { description, price, notes: field(form, "notes") || null, extra_date: extraDate } };
}

/** A planned visit with notes or extras, which a schedule change could remove. */
export type AttachedVisit = { date: string; notes: string | null; extras: number };

/**
 * The planned visits with notes or extras that saving these visits would remove
 * (their date is no longer in the list). The edit form asks before saving.
 */
export function removedAttachedVisits(
  attached: readonly AttachedVisit[],
  visits: readonly { date: string }[]
): AttachedVisit[] {
  const kept = new Set(visits.map((v) => v.date));
  return attached.filter((a) => !kept.has(a.date));
}

type DatedVisit = { date: string; status: string };
type DatedExtra = { date: string; price: number };

export type MonthSummary<V extends DatedVisit, E extends DatedExtra> = {
  month: string;
  label: string;
  visits: V[];
  extras: E[];
  done: number;
  skipped: number;
  extrasTotal: number;
};

/**
 * Visits and extras by month, oldest first. A month with only extras (e.g. a pet waste
 * fee after the season's last visit) still gets its own group, as does each month in
 * `alsoMonths` ("2026-01": billed months with nothing logged).
 */
export function groupVisitsAndExtras<V extends DatedVisit, E extends DatedExtra>(
  visits: readonly V[],
  extras: readonly E[],
  alsoMonths: readonly string[] = []
): MonthSummary<V, E>[] {
  const byDate = <T extends { date: string }>(list: readonly T[]) =>
    [...list].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  const months = [...new Set([...[...visits, ...extras].map((x) => monthKey(x.date)), ...alsoMonths])].sort();
  return months.map((month) => {
    const monthVisits = byDate(visits.filter((v) => monthKey(v.date) === month));
    const monthExtras = byDate(extras.filter((e) => monthKey(e.date) === month));
    return {
      month,
      label: formatMonth(month),
      visits: monthVisits,
      extras: monthExtras,
      done: monthVisits.filter((v) => v.status === "done").length,
      skipped: monthVisits.filter((v) => v.status === "skipped").length,
      extrasTotal: visitTotal(monthExtras),
    };
  });
}

/**
 * An agreement can be deleted until work is recorded on it: no visit marked done and no
 * extras logged. Otherwise it is ended. delete_agreement() (migration 005) enforces it.
 */
export function canDeleteAgreement(visits: readonly { status: string }[], extraCount: number): boolean {
  return extraCount === 0 && !visits.some((v) => v.status === ("done" satisfies VisitStatus));
}
