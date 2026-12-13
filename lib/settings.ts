import "server-only";
import { cache } from "react";
import { supabase } from "@/lib/supabase/server";
import { DEFAULT_CONTACT_THRESHOLDS, type ContactThresholds } from "@/lib/contact/last-contact";
import { DEFAULT_ACCENT } from "@/lib/company/accent";
import type { CompanyProfile, DocumentSettings } from "@/lib/company/profile";
import type { WordingSettings } from "@/lib/documents/input";
import { CONTRACT_WORDING_FIELDS, settingsColumn, type ContractWording } from "@/lib/contracts/wording";

/** Last Contact colour thresholds from the single app_settings row (defaults if the row is missing). */
export async function getContactThresholds(): Promise<ContactThresholds> {
  const { data, error } = await supabase
    .from("app_settings")
    .select("last_contact_green_days, last_contact_yellow_days")
    .eq("id", true)
    .maybeSingle();

  if (error) throw new Error(error.message);
  if (!data) return DEFAULT_CONTACT_THRESHOLDS;

  return {
    greenDays: data.last_contact_green_days,
    yellowDays: data.last_contact_yellow_days,
  };
}

/** Service types for agreements, in list order (inactive ones included, for old agreements' labels). */
export async function getServiceTypes() {
  const { data, error } = await supabase
    .from("service_types")
    .select("id, name, default_start_month, default_end_month, sort_order, active")
    .order("sort_order")
    .order("name");
  if (error) throw new Error(error.message);
  return data;
}

/** Tasks an agreement can include, in list order (inactive ones included). */
export async function getServiceTasks() {
  const { data, error } = await supabase
    .from("service_tasks")
    .select("id, name, sort_order, active")
    .order("sort_order")
    .order("name");
  if (error) throw new Error(error.message);
  return data;
}

/** Extras that can be added to an agreement, in list order (inactive ones included). */
export async function getExtraServices() {
  const { data, error } = await supabase
    .from("extra_services")
    .select("id, name, default_price, sort_order, active")
    .order("sort_order")
    .order("name");
  if (error) throw new Error(error.message);
  return data.map((e) => ({ ...e, default_price: e.default_price === null ? null : Number(e.default_price) }));
}

export type CompanySettings = CompanyProfile &
  DocumentSettings &
  WordingSettings & {
    /** Path of the logo in the "branding" Storage bucket; null if none. */
    logo_path: string | null;
    /** The company colour, e.g. "#1d4ed8". */
    accent_color: string;
  };

/** The company profile, document defaults, next numbers (migration 006), standard wording (008) and colour (012). */
export async function getCompanySettings(): Promise<CompanySettings> {
  const { data, error } = await supabase
    .from("app_settings")
    .select(
      "company_name, company_address, company_phone, company_email, sender_email, payment_instructions, logo_path, accent_color, default_tax_rate, estimate_valid_days, invoice_due_days, next_project_number, next_maintenance_number, estimate_allowance_text, estimate_payment_terms_text, estimate_approval_text, invoice_message"
    )
    .eq("id", true)
    .single();
  if (error) throw new Error(error.message);
  return { ...data, default_tax_rate: Number(data.default_tax_rate) };
}

/** The standard contract wording (migration 009), named as a contract's fields. */
export async function getContractWording(): Promise<ContractWording> {
  const { data, error } = await supabase
    .from("app_settings")
    .select(
      "contract_overview_text, contract_objective_text, contract_billing_text, contract_additional_services_text, contract_pet_waste_text, contract_contact_text, contract_footer_text, contract_calendar_note_text"
    )
    .eq("id", true)
    .single();
  if (error) throw new Error(error.message);
  return Object.fromEntries(CONTRACT_WORDING_FIELDS.map(({ name }) => [name, data[settingsColumn(name)]])) as ContractWording;
}

/** What every page shows: the company name, logo and colour. Read once per request. */
export const getBranding = cache(async (): Promise<{ name: string; logoPath: string | null; accent: string }> => {
  const { data, error } = await supabase
    .from("app_settings")
    .select("company_name, logo_path, accent_color")
    .eq("id", true)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return {
    name: data?.company_name ?? "",
    logoPath: data?.logo_path ?? null,
    accent: data?.accent_color ?? DEFAULT_ACCENT,
  };
});
