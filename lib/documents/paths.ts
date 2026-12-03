import type { DocumentType } from "@/lib/invoices/status";

/** The page of an estimate (/estimates/…) or invoice (/invoices/…). */
export function documentPath(type: DocumentType | string, id: string): string {
  return `/${type === "estimate" ? "estimates" : "invoices"}/${id}`;
}

export function documentLabel(type: DocumentType | string): "Estimate" | "Invoice" {
  return type === "estimate" ? "Estimate" : "Invoice";
}
