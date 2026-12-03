import { notFound, redirect } from "next/navigation";
import { supabase } from "@/lib/supabase/server";
import { Card } from "@/components/ui/card";
import { isInvoiceLocked, type DocumentType } from "@/lib/invoices/status";
import { invoiceNumberLabel } from "@/lib/invoices/format";
import { projectNumberLabel } from "@/lib/jobs/number";
import { documentLabel, documentPath } from "@/lib/documents/paths";
import { DocumentDetailsForm } from "./details-form";

/** The edit page of an estimate or invoice. A void invoice can't be edited. */
export async function DocumentEdit({ id, type }: { id: string; type: DocumentType }) {
  const { data: doc, error } = await supabase
    .from("invoices")
    .select("*, clients(name), jobs(title, project_number)")
    .eq("id", id)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!doc) notFound();
  if (doc.document_type !== type) redirect(`${documentPath(doc.document_type, id)}/edit`);
  if (isInvoiceLocked(doc.status)) redirect(documentPath(type, id));

  const num = (n: number | null) => (n === null ? null : Number(n));

  return (
    <div className="max-w-2xl">
      <h1 className="mb-6 text-xl font-semibold text-gray-900">
        Edit {documentLabel(type)} {invoiceNumberLabel(doc.number)}
      </h1>
      <Card>
        <DocumentDetailsForm
          doc={{
            ...doc,
            document_type: type,
            tax_rate: Number(doc.tax_rate),
            allowance_amount: num(doc.allowance_amount),
            deposit_amount: num(doc.deposit_amount),
          }}
          clientName={doc.clients?.name ?? "—"}
          projectLabel={
            doc.jobs ? `${projectNumberLabel(doc.jobs.project_number)} ${doc.jobs.title}` : "None (maintenance invoice)"
          }
          cancelHref={documentPath(type, id)}
        />
      </Card>
    </div>
  );
}
