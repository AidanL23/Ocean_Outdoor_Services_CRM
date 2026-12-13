import "server-only";
import { supabase } from "@/lib/supabase/server";
import { getCompanySettings } from "@/lib/settings";
import { loadAgreement } from "@/lib/agreements/load";
import { logoDataUri } from "@/lib/documents/load";
import { buildContractModel, contractFileName, type ContractModel } from "./model";
import { renderContractFooter, renderContractHtml } from "./render";
import { CONTRACT_WORDING_FIELDS, type ContractWording } from "./wording";

export type LoadedContract = {
  id: string;
  agreementId: string;
  clientId: string;
  clientName: string;
  serviceType: string;
  version: number;
  status: string;
  model: ContractModel;
  html: string;
  /** Printed at the foot of every PDF page. */
  footer: string;
  fileName: string;
};

/**
 * A contract ready to show or print: its wording with the agreement's current schedule,
 * prices and visits, as HTML, with its footer and file name. Null if it doesn't exist.
 */
export async function loadContract(id: string): Promise<LoadedContract | null> {
  const { data: contract, error } = await supabase.from("agreement_contracts").select("*").eq("id", id).maybeSingle();
  if (error) throw new Error(error.message);
  if (!contract) return null;

  const [loaded, settings] = await Promise.all([loadAgreement(contract.agreement_id), getCompanySettings()]);
  if (!loaded) return null;
  const { agreement: a, parts, visits, tasks } = loaded;
  const clientName = a.clients?.name ?? "";
  const address = a.properties?.address ?? null;

  const model = buildContractModel({
    agreement: {
      billing_type: a.billing_type,
      start_date: a.start_date,
      end_date: a.end_date,
      billing_months: a.billing_months,
      monthly_price: a.monthly_price === null ? null : Number(a.monthly_price),
      price_per_visit: a.price_per_visit === null ? null : Number(a.price_per_visit),
      service_areas: a.service_areas,
    },
    serviceType: a.service_types?.name ?? "",
    clientName,
    address,
    tasks: tasks.map((t) => t.name),
    parts,
    visits,
    wording: Object.fromEntries(CONTRACT_WORDING_FIELDS.map(({ name }) => [name, contract[name]])) as ContractWording,
    company: {
      name: settings.company_name,
      address: settings.company_address,
      phone: settings.company_phone,
      email: settings.company_email,
      logo: await logoDataUri(settings.logo_path),
      accent: settings.accent_color,
    },
  });

  return {
    id: contract.id,
    agreementId: contract.agreement_id,
    clientId: a.client_id,
    clientName,
    serviceType: a.service_types?.name ?? "",
    version: contract.version,
    status: contract.status,
    model,
    html: renderContractHtml(model),
    footer: renderContractFooter(model),
    fileName: contractFileName({ address, clientName, startDate: a.start_date, version: contract.version }),
  };
}
