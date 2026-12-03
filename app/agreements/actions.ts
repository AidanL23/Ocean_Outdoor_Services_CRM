"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { supabase } from "@/lib/supabase/server";
import { removeStoredPdfs, storedPdfPaths } from "@/lib/documents/cleanup";
import {
  isAgreementStatus,
  statusAfterSave,
  type AgreementStatus,
  type SaveIntent,
  type VisitStatus,
} from "@/lib/agreements/constants";
import { formatDate, monthKey, priceForDate, type RecordedVisit } from "@/lib/agreements/schedule";
import { draftMaintenance } from "@/lib/invoices/draft-maintenance";
import { checkVisitStatus, parseExtraForm, parseVisitForm, type Term } from "@/lib/agreements/visits";
import { calendarDate } from "@/lib/contact/last-contact";
import { APP_TIME_ZONE } from "@/lib/time-zone";
import {
  agreedPrice,
  agreementToInput,
  keepAgreedPrice,
  renewalInput,
  validateAgreement,
  type AgreementInput,
  type ValidAgreement,
} from "@/lib/agreements/input";
import { loadAgreement } from "@/lib/agreements/load";

export type SaveAgreementResult = { errors: string[] };

const SAVE_INTENTS: readonly SaveIntent[] = ["draft", "activate", "save"];

/** Writes the agreement with its parts, tasks and visits in one transaction. Returns its id. */
async function writeAgreement(
  id: string | null,
  clientId: string,
  status: AgreementStatus,
  value: ValidAgreement,
  renewedFromId: string | null = null
): Promise<{ id: string } | { error: string }> {
  const { data, error } = await supabase.rpc("save_service_agreement", {
    p_id: id,
    p_agreement: {
      client_id: clientId,
      property_id: value.propertyId,
      service_type_id: value.serviceTypeId,
      billing_type: value.billingType,
      status,
      start_date: value.startDate,
      end_date: value.endDate,
      billing_months: value.billingMonths,
      monthly_price: value.monthlyPrice,
      price_per_visit: value.pricePerVisit,
      service_areas: value.serviceAreas,
      notes: value.notes,
      renewed_from_id: renewedFromId,
    },
    p_parts: value.parts.map((p) => ({
      start_date: p.startDate,
      end_date: p.endDate,
      interval_weeks: p.intervalWeeks,
      price_per_visit: p.pricePerVisit,
    })),
    p_task_ids: value.taskIds,
    p_visits: value.visits.map((v) => ({
      visit_date: v.date,
      price: v.price,
      part_index: v.partIndex,
    })),
  });
  if (error) return { error: `Couldn't save the agreement: ${error.message}` };
  return { id: data };
}

/**
 * What a save must respect: the visits marked done or skipped (always kept) and the
 * extras (their dates must stay within the agreement's).
 */
async function loadRecords(
  agreementId: string
): Promise<
  { visits: RecordedVisit[]; extras: { date: string; description: string }[] } | { error: string }
> {
  const [visitsRes, extrasRes] = await Promise.all([
    supabase
      .from("agreement_visits")
      .select("visit_date, price")
      .eq("agreement_id", agreementId)
      .neq("status", "planned" satisfies VisitStatus),
    supabase.from("agreement_extras").select("extra_date, description").eq("agreement_id", agreementId),
  ]);
  if (visitsRes.error) return { error: visitsRes.error.message };
  if (extrasRes.error) return { error: extrasRes.error.message };
  return {
    visits: visitsRes.data.map((v) => ({ date: v.visit_date, price: Number(v.price) })),
    extras: extrasRes.data.map((e) => ({ date: e.extra_date, description: e.description })),
  };
}

function revalidateAgreement(clientId: string, agreementId: string) {
  revalidatePath("/clients");
  revalidatePath(`/clients/${clientId}`);
  revalidatePath(`/agreements/${agreementId}`);
}

/**
 * Creates (agreementId null, for clientId) or updates an agreement from the form.
 * Drafts are saved as drafts or activated; active and ended agreements keep their status
 * and their agreed monthly price, unless `recalculatePrice` is set.
 */
export async function saveAgreement(
  agreementId: string | null,
  clientId: string,
  intent: SaveIntent,
  input: AgreementInput,
  recalculatePrice: boolean = false
): Promise<SaveAgreementResult> {
  if (!SAVE_INTENTS.includes(intent)) return { errors: ["Unknown save action."] };

  let current: AgreementStatus | null = null;
  let value: ValidAgreement;
  if (agreementId) {
    const { data, error } = await supabase
      .from("service_agreements")
      .select("client_id, status, billing_type, billing_months, monthly_price")
      .eq("id", agreementId)
      .maybeSingle();
    if (error) return { errors: [error.message] };
    if (!data) return { errors: ["This agreement no longer exists."] };
    clientId = data.client_id; // never moves to another client
    current = isAgreementStatus(data.status) ? data.status : "draft";

    // Visits marked done or skipped stay, whatever the form sent (it may be out of date).
    const recorded = await loadRecords(agreementId);
    if ("error" in recorded) return { errors: [recorded.error] };
    const parsed = validateAgreement(input, recorded.visits, recorded.extras);
    if (!parsed.ok) return { errors: parsed.errors };
    value = keepAgreedPrice(parsed.value, agreedPrice(data), recalculatePrice === true);
  } else {
    const parsed = validateAgreement(input);
    if (!parsed.ok) return { errors: parsed.errors };
    value = parsed.value;
    const { data, error } = await supabase.from("clients").select("id").eq("id", clientId).maybeSingle();
    if (error) return { errors: [error.message] };
    if (!data) return { errors: ["This client no longer exists."] };
  }

  if (value.propertyId) {
    const { data, error } = await supabase
      .from("properties")
      .select("id")
      .eq("id", value.propertyId)
      .eq("client_id", clientId)
      .maybeSingle();
    if (error) return { errors: [error.message] };
    if (!data) return { errors: ["Choose one of this client's properties."] };
  }

  const saved = await writeAgreement(agreementId, clientId, statusAfterSave(current, intent), value);
  if ("error" in saved) return { errors: [saved.error] };

  // A changed price or billing detail took its lines off open drafts: add them back as they now are.
  if (agreementId) await refreshOpenDrafts(clientId);

  revalidateAgreement(clientId, saved.id);
  redirect(`/agreements/${saved.id}`);
}

/** Ends an active agreement. It stays on the client page, marked Ended. */
export async function endAgreement(agreementId: string) {
  const { data, error } = await supabase
    .from("service_agreements")
    .update({ status: "ended" satisfies AgreementStatus, ended_on: today() })
    .eq("id", agreementId)
    .eq("status", "active" satisfies AgreementStatus)
    .select("client_id")
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (data) revalidateAgreement(data.client_id, agreementId);
}

/**
 * Deletes an agreement with its schedule, tasks, visits and contracts (with their saved PDFs),
 * then opens the client. Refused once a visit is marked done, an extra is logged or a contract
 * is accepted (end it instead).
 */
export async function deleteAgreement(agreementId: string) {
  // An accepted contract is kept on record, like the agreement's work: end it instead.
  const { count: accepted, error: acceptedError } = await supabase
    .from("agreement_contracts")
    .select("id", { count: "exact", head: true })
    .eq("agreement_id", agreementId)
    .eq("status", "accepted");
  if (acceptedError) throw new Error(acceptedError.message);
  if (accepted) throw new Error("This agreement has an accepted contract, so it can't be deleted. End it instead.");

  // Its other contracts are deleted with it: read their stored PDFs first, to remove them after.
  const pdfs = await storedPdfPaths({ agreementId });
  const { data: clientId, error } = await supabase.rpc("delete_agreement", {
    p_agreement_id: agreementId,
  });
  if (error) throw new Error(error.message);
  await removeStoredPdfs(pdfs);
  revalidateAgreement(clientId, agreementId);
  redirect(`/clients/${clientId}`);
}

/**
 * Copies an agreement as a new draft for the same dates next year (see renewalInput),
 * then opens it for editing. An agreement is renewed only once: if a renewal already
 * exists, it opens that one instead of making another.
 */
export async function renewAgreement(agreementId: string) {
  const { data: existing, error: existingError } = await supabase
    .from("service_agreements")
    .select("id, status")
    .eq("renewed_from_id", agreementId)
    .order("created_at")
    .limit(1)
    .maybeSingle();
  if (existingError) throw new Error(existingError.message);
  if (existing) {
    redirect(existing.status === "draft" ? `/agreements/${existing.id}/edit` : `/agreements/${existing.id}`);
  }

  const loaded = await loadAgreement(agreementId);
  if (!loaded) throw new Error("This agreement no longer exists.");
  const { agreement, parts, visits, tasks } = loaded;

  const input = renewalInput(
    agreementToInput(
      agreement,
      parts,
      visits.map((v) => v.visit_date),
      tasks.map((t) => t.id)
    )
  );
  const parsed = validateAgreement(input);
  if (!parsed.ok) throw new Error(`Couldn't renew: ${parsed.errors.join(" ")}`);

  const saved = await writeAgreement(null, agreement.client_id, "draft", parsed.value, agreementId);
  if ("error" in saved) throw new Error(saved.error);

  revalidateAgreement(agreement.client_id, saved.id);
  revalidatePath(`/agreements/${agreementId}`);
  redirect(`/agreements/${saved.id}/edit`);
}

// --- Visits and extras (Phase 3b) ---------------------------------------------------
// Recorded on active and ended agreements; a draft's visits are only planned, and are
// changed on its edit page. None of this changes the agreement's monthly price.

export type VisitFormState = { error: string | null; saved: boolean };

type AgreementForVisits = {
  id: string;
  client_id: string;
  term: Term;
  /** On call: the agreement's per-visit price. */
  price_per_visit: number | null;
};

async function agreementForVisits(
  agreementId: string
): Promise<{ agreement: AgreementForVisits } | { error: string }> {
  const { data, error } = await supabase
    .from("service_agreements")
    .select("id, client_id, status, start_date, end_date, price_per_visit")
    .eq("id", agreementId)
    .maybeSingle();
  if (error) return { error: error.message };
  if (!data) return { error: "This agreement no longer exists." };
  if (data.status === ("draft" satisfies AgreementStatus)) {
    return { error: "This agreement is a draft. Activate it before recording visits and extras." };
  }
  return {
    agreement: {
      id: data.id,
      client_id: data.client_id,
      term: { startDate: data.start_date, endDate: data.end_date },
      price_per_visit: data.price_per_visit === null ? null : Number(data.price_per_visit),
    },
  };
}

/** A visit with its agreement, which must not be a draft. */
async function visitWithAgreement(visitId: string) {
  const { data, error } = await supabase
    .from("agreement_visits")
    .select("id, agreement_id, visit_date, status")
    .eq("id", visitId)
    .maybeSingle();
  if (error) return { error: error.message };
  if (!data) return { error: "This visit no longer exists. Reload the page." };
  const found = await agreementForVisits(data.agreement_id);
  if ("error" in found) return found;
  return { visit: data, agreement: found.agreement };
}

/** Postgres unique violation on (agreement_id, visit_date). */
function visitSaveError(error: { code?: string; message: string }, date: string): string {
  return error.code === "23505" ? `There's already a visit on ${date}.` : error.message;
}

const today = () => calendarDate(new Date(), APP_TIME_ZONE);
const failed = (error: string): VisitFormState => ({ error, saved: false });
const SAVED: VisitFormState = { error: null, saved: true };

/** Tops up each of the client's open drafts. */
async function refreshOpenDrafts(clientId: string) {
  const { data, error } = await supabase
    .from("invoices")
    .select("billing_month")
    .eq("client_id", clientId)
    .eq("status", "draft")
    .eq("document_type", "invoice")
    .not("billing_month", "is", null);
  // The agreement is saved either way; drafting the month again adds anything missed.
  if (error) return console.error("Couldn't read the open drafts:", error.message);
  for (const draft of data) await addToOpenDraft(clientId, draft.billing_month!);
}

/**
 * Adds something just logged to the client's draft invoice for that month, if there is one.
 * A failure is left for the next "Draft maintenance invoices" run: the record is saved.
 */
async function addToOpenDraft(clientId: string, date: string) {
  try {
    const result = await draftMaintenance(monthKey(date), { clientId, create: false });
    for (const id of result.invoiceIds) revalidatePath(`/invoices/${id}`);
  } catch (e) {
    console.error("Couldn't add to the draft invoice:", e);
  }
}

/** Marks a visit done or skipped, or back to planned. The status comes from the button pressed. */
export async function setVisitStatus(
  visitId: string,
  _prev: VisitFormState,
  formData: FormData
): Promise<VisitFormState> {
  const found = await visitWithAgreement(visitId);
  if ("error" in found) return failed(found.error);
  const status = checkVisitStatus(formData.get("status"), found.visit.visit_date, today());
  if (!status.ok) return failed(status.error);

  const { error } = await supabase.from("agreement_visits").update({ status: status.value }).eq("id", visitId);
  if (error) return failed(error.message);
  await addToOpenDraft(found.agreement.client_id, found.visit.visit_date);
  revalidatePath(`/agreements/${found.agreement.id}`);
  return SAVED;
}

/** Changes a visit's date (weather) and notes. Its extras move with it. */
export async function updateVisit(
  visitId: string,
  _prev: VisitFormState,
  formData: FormData
): Promise<VisitFormState> {
  const found = await visitWithAgreement(visitId);
  if ("error" in found) return failed(found.error);
  const parsed = parseVisitForm(formData, found.agreement.term);
  if (!parsed.ok) return failed(parsed.error);
  // A visit already marked done can't move to a day that hasn't come yet.
  const status = checkVisitStatus(found.visit.status, parsed.value.visit_date, today());
  if (!status.ok) return failed(status.error);

  const { error } = await supabase.from("agreement_visits").update(parsed.value).eq("id", visitId);
  if (error) return failed(visitSaveError(error, formatDate(parsed.value.visit_date)));
  // A moved visit came off its old draft: put it and its extras on the new month's.
  await addToOpenDraft(found.agreement.client_id, parsed.value.visit_date);
  revalidatePath(`/agreements/${found.agreement.id}`);
  return SAVED;
}

/**
 * Adds a one-off visit (e.g. an on-call visit). Priced like the schedule part that
 * covers its date, or at the on-call price; the monthly price doesn't change.
 */
export async function addVisit(
  agreementId: string,
  _prev: VisitFormState,
  formData: FormData
): Promise<VisitFormState> {
  const found = await agreementForVisits(agreementId);
  if ("error" in found) return failed(found.error);
  const { agreement } = found;
  const parsed = parseVisitForm(formData, agreement.term);
  if (!parsed.ok) return failed(parsed.error);

  const { data: parts, error: partsError } = await supabase
    .from("agreement_schedule_parts")
    .select("start_date, end_date, interval_weeks, price_per_visit")
    .eq("agreement_id", agreementId)
    .order("sort_order");
  if (partsError) return failed(partsError.message);
  const price =
    parts.length === 0
      ? (agreement.price_per_visit ?? 0)
      : priceForDate(
          parsed.value.visit_date,
          parts.map((p) => ({
            startDate: p.start_date,
            endDate: p.end_date,
            intervalWeeks: p.interval_weeks,
            pricePerVisit: Number(p.price_per_visit),
          }))
        );

  const { error } = await supabase
    .from("agreement_visits")
    .insert({ agreement_id: agreementId, ...parsed.value, price, schedule_part_id: null });
  if (error) return failed(visitSaveError(error, formatDate(parsed.value.visit_date)));
  revalidatePath(`/agreements/${agreementId}`);
  return SAVED;
}

/** Removes a planned visit. Its extras stay on the agreement. Done or skipped visits are kept. */
export async function removeVisit(visitId: string) {
  const found = await visitWithAgreement(visitId);
  if ("error" in found) throw new Error(found.error);
  if (found.visit.status !== ("planned" satisfies VisitStatus)) {
    throw new Error("Only planned visits can be removed. Set it back to planned first.");
  }
  const { error } = await supabase
    .from("agreement_visits")
    .delete()
    .eq("id", visitId)
    .eq("status", "planned" satisfies VisitStatus);
  if (error) throw new Error(error.message);
  revalidatePath(`/agreements/${found.agreement.id}`);
}

/**
 * Adds an extra (hedge trimming, pet waste fee) at a visit (visitId) or straight to the
 * agreement with its own date. Billed on top of the agreement; its price doesn't change.
 */
export async function addExtra(
  agreementId: string,
  visitId: string | null,
  _prev: VisitFormState,
  formData: FormData
): Promise<VisitFormState> {
  const found = await agreementForVisits(agreementId);
  if ("error" in found) return failed(found.error);
  const parsed = parseExtraForm(formData, visitId ? null : found.agreement.term);
  if (!parsed.ok) return failed(parsed.error);

  let extraDate = parsed.value.extra_date;
  if (visitId) {
    const { data, error } = await supabase
      .from("agreement_visits")
      .select("visit_date")
      .eq("id", visitId)
      .eq("agreement_id", agreementId)
      .maybeSingle();
    if (error) return failed(error.message);
    if (!data) return failed("This visit no longer exists. Reload the page.");
    extraDate = data.visit_date;
  }
  if (!extraDate) return failed("Enter a date.");

  const { error } = await supabase.from("agreement_extras").insert({
    agreement_id: agreementId,
    visit_id: visitId,
    extra_date: extraDate,
    description: parsed.value.description,
    price: parsed.value.price,
    notes: parsed.value.notes,
  });
  if (error) return failed(error.message);
  await addToOpenDraft(found.agreement.client_id, extraDate);
  revalidatePath(`/agreements/${agreementId}`);
  return SAVED;
}

export async function removeExtra(extraId: string) {
  const { data, error } = await supabase
    .from("agreement_extras")
    .delete()
    .eq("id", extraId)
    .select("agreement_id")
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (data) revalidatePath(`/agreements/${data.agreement_id}`);
}
