import "server-only";
import { supabase } from "@/lib/supabase/server";
import { getCompanySettings } from "@/lib/settings";
import { isDocumentType } from "@/lib/invoices/status";
import { buildDocumentModel, type DocumentModel } from "./model";
import { documentFileName } from "./file-name";
import { sharedAddress } from "@/lib/invoices/maintenance";
import { renderDocumentHtml } from "./render";

/** The company logo as a data: URI, so the document needs nothing else to show it. */
export async function logoDataUri(path: string | null): Promise<string | null> {
  if (!path) return null;
  const { data, error } = await supabase.storage.from("branding").download(path);
  if (error) return null;
  const bytes = Buffer.from(await data.arrayBuffer());
  return `data:${data.type || "image/png"};base64,${bytes.toString("base64")}`;
}

/** The property shared by the agreements an invoice's lines bill, or null. */
async function billedAddress(invoiceId: string): Promise<string | null> {
  const of = "service_agreements(properties(address))";
  const { data, error } = await supabase
    .from("invoice_line_items")
    .select(`${of}, agreement_visits(${of}), agreement_extras(${of})`)
    .eq("invoice_id", invoiceId);
  if (error) throw new Error(error.message);
  const addresses = data.flatMap((line) => {
    const agreement =
      line.service_agreements ?? line.agreement_visits?.service_agreements ?? line.agreement_extras?.service_agreements;
    // A line typed by hand bills no agreement.
    return agreement ? [agreement.properties?.address ?? null] : [];
  });
  return sharedAddress(addresses);
}

export type LoadedDocument = {
  id: string;
  clientId: string;
  jobId: string | null;
  model: DocumentModel;
  html: string;
  fileName: string;
};

/**
 * An estimate or invoice ready to show or print: its model, HTML and file name. The address
 * is the project's property. For a maintenance invoice (no project) it is the property its
 * billed agreements share, else the client's first. Null if the document doesn't exist.
 */
export async function loadDocument(id: string): Promise<LoadedDocument | null> {
  const { data: doc, error } = await supabase
    .from("invoices")
    .select("*, clients(name), jobs(properties(address))")
    .eq("id", id)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!doc) return null;
  if (!isDocumentType(doc.document_type)) throw new Error(`Unknown document type ${doc.document_type}.`);

  const [lines, payments, settings, clientProperty] = await Promise.all([
    supabase
      .from("invoice_line_items")
      .select("line_date, description, qty, unit_price, discount_pct")
      .eq("invoice_id", id)
      .order("sort_order")
      .order("created_at"),
    supabase
      .from("payments")
      .select("payment_date, amount, is_deposit")
      .eq("invoice_id", id)
      .order("payment_date")
      .order("created_at"),
    getCompanySettings(),
    doc.job_id
      ? Promise.resolve({ data: null, error: null })
      : supabase
          .from("properties")
          .select("address")
          .eq("client_id", doc.client_id)
          .order("created_at")
          .limit(1)
          .maybeSingle(),
  ]);
  if (lines.error) throw new Error(lines.error.message);
  if (payments.error) throw new Error(payments.error.message);
  if (clientProperty.error) throw new Error(clientProperty.error.message);

  const billed = doc.job_id ? null : await billedAddress(id);
  const address = doc.jobs?.properties?.address ?? billed ?? clientProperty.data?.address ?? null;
  const model = buildDocumentModel({
    doc: {
      ...doc,
      document_type: doc.document_type,
      tax_rate: Number(doc.tax_rate),
      allowance_amount: doc.allowance_amount === null ? null : Number(doc.allowance_amount),
      deposit_amount: doc.deposit_amount === null ? null : Number(doc.deposit_amount),
    },
    lines: lines.data.map((l) => ({
      ...l,
      qty: Number(l.qty),
      unit_price: Number(l.unit_price),
      discount_pct: Number(l.discount_pct),
    })),
    payments: payments.data.map((p) => ({ ...p, amount: Number(p.amount) })),
    clientName: doc.clients?.name ?? "",
    address,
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
    id: doc.id,
    clientId: doc.client_id,
    jobId: doc.job_id,
    model,
    html: renderDocumentHtml(model),
    fileName: documentFileName({
      type: doc.document_type,
      number: doc.number ?? "Draft",
      title: doc.title,
      address,
      date: doc.invoice_date,
    }),
  };
}
