"use server";

import { revalidatePath } from "next/cache";
import { supabase } from "@/lib/supabase/server";
import { parseThresholds } from "@/lib/contact/last-contact";
import {
  listErrorMessage,
  parseExtraServiceForm,
  parseServiceTaskForm,
  parseServiceTypeForm,
  submittedListValues,
} from "@/lib/agreements/service-lists";
import {
  documentSettingsChanges,
  LOGO_TYPES,
  logoError,
  parseCompanyProfileForm,
  parseDocumentSettingsForm,
} from "@/lib/company/profile";
import { accentError, normaliseAccent } from "@/lib/company/accent";
import { parseWordingSettingsForm } from "@/lib/documents/input";
import { parseContractWordingForm } from "@/lib/contracts/input";
import { CONTRACT_WORDING_FIELDS, settingsColumn } from "@/lib/contracts/wording";

export type ThresholdsFormState = { error: string | null; saved: boolean };

export async function saveContactThresholds(
  _prev: ThresholdsFormState,
  formData: FormData
): Promise<ThresholdsFormState> {
  const parsed = parseThresholds(formData);
  if (!parsed.ok) return { error: parsed.error, saved: false };

  const { error } = await supabase.from("app_settings").upsert({
    id: true,
    last_contact_green_days: parsed.value.greenDays,
    last_contact_yellow_days: parsed.value.yellowDays,
    updated_at: new Date().toISOString(),
  });

  if (error) return { error: error.message, saved: false };

  // Colours appear on the clients list and every client page.
  revalidatePath("/", "layout");
  return { error: null, saved: true };
}

// --- Service types, tasks and extras (agreements) -----------------------------

export type ListFormState = {
  error: string | null;
  saved: boolean;
  /** What was submitted, so a rejected row shows what was typed rather than snapping back. */
  values?: Record<string, string>;
};

/** Next sort_order for a new entry: after the last one. */
async function nextSortOrder(table: "service_types" | "service_tasks" | "extra_services"): Promise<number> {
  const { data, error } = await supabase
    .from(table)
    .select("sort_order")
    .order("sort_order", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return (data?.sort_order ?? 0) + 1;
}

/** id null adds a type. Entries are deactivated, never deleted, so old agreements keep their label. */
export async function saveServiceType(
  id: string | null,
  _prev: ListFormState,
  formData: FormData
): Promise<ListFormState> {
  const parsed = parseServiceTypeForm(formData);
  if (!parsed.ok) return { error: parsed.error, saved: false, values: submittedListValues(formData) };
  const { sort_order, ...fields } = parsed.value;

  const { error } = id
    ? await supabase
        .from("service_types")
        .update(sort_order === null ? fields : { ...fields, sort_order })
        .eq("id", id)
    : await supabase
        .from("service_types")
        .insert({ ...fields, sort_order: sort_order ?? (await nextSortOrder("service_types")) });

  if (error) return { error: listErrorMessage(error), saved: false, values: submittedListValues(formData) };
  // Type names appear on the clients list, client pages and agreement pages.
  revalidatePath("/", "layout");
  return { error: null, saved: true };
}

export async function saveServiceTask(
  id: string | null,
  _prev: ListFormState,
  formData: FormData
): Promise<ListFormState> {
  const parsed = parseServiceTaskForm(formData);
  if (!parsed.ok) return { error: parsed.error, saved: false, values: submittedListValues(formData) };
  const { sort_order, ...fields } = parsed.value;

  const { error } = id
    ? await supabase
        .from("service_tasks")
        .update(sort_order === null ? fields : { ...fields, sort_order })
        .eq("id", id)
    : await supabase
        .from("service_tasks")
        .insert({ ...fields, sort_order: sort_order ?? (await nextSortOrder("service_tasks")) });

  if (error) return { error: listErrorMessage(error), saved: false, values: submittedListValues(formData) };
  revalidatePath("/", "layout");
  return { error: null, saved: true };
}

/** Extras keep their own copy of the name and price, so editing the list doesn't change logged extras. */
export async function saveExtraService(
  id: string | null,
  _prev: ListFormState,
  formData: FormData
): Promise<ListFormState> {
  const parsed = parseExtraServiceForm(formData);
  if (!parsed.ok) return { error: parsed.error, saved: false, values: submittedListValues(formData) };
  const { sort_order, ...fields } = parsed.value;

  const { error } = id
    ? await supabase
        .from("extra_services")
        .update(sort_order === null ? fields : { ...fields, sort_order })
        .eq("id", id)
    : await supabase
        .from("extra_services")
        .insert({ ...fields, sort_order: sort_order ?? (await nextSortOrder("extra_services")) });

  if (error) return { error: listErrorMessage(error), saved: false, values: submittedListValues(formData) };
  revalidatePath("/settings");
  return { error: null, saved: true };
}

// --- Company profile, document defaults and numbering (Phase 5) ---------------

export type SettingsFormState = { error: string | null; saved: boolean };

export async function saveCompanyProfile(
  _prev: SettingsFormState,
  formData: FormData
): Promise<SettingsFormState> {
  const parsed = parseCompanyProfileForm(formData);
  if (!parsed.ok) return { error: parsed.error, saved: false };

  const { error } = await supabase
    .from("app_settings")
    .update({ ...parsed.value, updated_at: new Date().toISOString() })
    .eq("id", true);
  if (error) return { error: error.message, saved: false };

  // The company name is in the header of every page.
  revalidatePath("/", "layout");
  return { error: null, saved: true };
}

export async function saveDocumentSettings(
  _prev: SettingsFormState,
  formData: FormData
): Promise<SettingsFormState> {
  const parsed = parseDocumentSettingsForm(formData);
  if (!parsed.ok) return { error: parsed.error, saved: false };

  // A next number already used is refused by the database (migration 007), with a message
  // such as "P1087 is already used, so the next project number must be 1088 or more."
  const { error } = await supabase
    .from("app_settings")
    .update({ ...documentSettingsChanges(parsed.value, formData), updated_at: new Date().toISOString() })
    .eq("id", true);
  if (error) return { error: error.message, saved: false };

  revalidatePath("/settings");
  return { error: null, saved: true };
}

/** The standard wording copied to new estimates and invoices (migration 008). */
export async function saveWordingSettings(
  _prev: SettingsFormState,
  formData: FormData
): Promise<SettingsFormState> {
  const parsed = parseWordingSettingsForm(formData);
  if (!parsed.ok) return { error: parsed.error, saved: false };

  const { error } = await supabase
    .from("app_settings")
    .update({ ...parsed.value, updated_at: new Date().toISOString() })
    .eq("id", true);
  if (error) return { error: error.message, saved: false };

  revalidatePath("/settings");
  return { error: null, saved: true };
}

/** The standard contract wording (Phase 6b), copied to each new contract. */
export async function saveContractWording(
  _prev: SettingsFormState,
  formData: FormData
): Promise<SettingsFormState> {
  const parsed = parseContractWordingForm(formData, { settings: true });
  if (!parsed.ok) return { error: parsed.error, saved: false };

  const columns = Object.fromEntries(
    CONTRACT_WORDING_FIELDS.map(({ name }) => [settingsColumn(name), parsed.value[name]])
  );
  const { error } = await supabase
    .from("app_settings")
    .update({ ...columns, updated_at: new Date().toISOString() })
    .eq("id", true);
  if (error) return { error: error.message, saved: false };

  revalidatePath("/settings");
  return { error: null, saved: true };
}

/** The company colour (migration 012), used through the app and on new PDFs. */
export async function saveAccentColour(
  _prev: SettingsFormState,
  formData: FormData
): Promise<SettingsFormState> {
  const accent = normaliseAccent(String(formData.get("accent_color") ?? ""));
  const invalid = accentError(accent);
  if (invalid) return { error: invalid, saved: false };

  const { error } = await supabase
    .from("app_settings")
    .update({ accent_color: accent, updated_at: new Date().toISOString() })
    .eq("id", true);
  if (error) return { error: error.message, saved: false };

  // Every page is drawn in this colour.
  revalidatePath("/", "layout");
  return { error: null, saved: true };
}

const LOGO_BUCKET = "branding";

/** Replaces the logo. Each upload gets a new file name, so browsers never show the old one. */
export async function uploadLogo(_prev: SettingsFormState, formData: FormData): Promise<SettingsFormState> {
  const file = formData.get("logo");
  if (!(file instanceof File)) return { error: "Choose an image file.", saved: false };
  const fileError = logoError(file);
  if (fileError) return { error: fileError, saved: false };

  const path = `logo-${crypto.randomUUID()}.${LOGO_TYPES[file.type]}`;
  const { error: uploadError } = await supabase.storage
    .from(LOGO_BUCKET)
    .upload(path, file, { contentType: file.type });
  if (uploadError) return { error: uploadError.message, saved: false };

  return setLogoPath(path);
}

export async function removeLogo(): Promise<void> {
  const result = await setLogoPath(null);
  if (result.error) throw new Error(result.error);
}

/** Points the settings at the new logo (or none), then deletes the old file. */
async function setLogoPath(path: string | null): Promise<SettingsFormState> {
  const { data: current, error: loadError } = await supabase
    .from("app_settings")
    .select("logo_path")
    .eq("id", true)
    .single();
  if (loadError) return { error: loadError.message, saved: false };

  const { error } = await supabase
    .from("app_settings")
    .update({ logo_path: path, updated_at: new Date().toISOString() })
    .eq("id", true);
  if (error) return { error: error.message, saved: false };

  // Best effort: a leftover old file is harmless.
  if (current.logo_path && current.logo_path !== path) {
    await supabase.storage.from(LOGO_BUCKET).remove([current.logo_path]);
  }

  revalidatePath("/", "layout");
  return { error: null, saved: true };
}
