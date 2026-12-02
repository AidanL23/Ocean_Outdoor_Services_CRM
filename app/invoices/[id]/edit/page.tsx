import { notFound, redirect } from "next/navigation";
import { supabase } from "@/lib/supabase/server";
import { Card } from "@/components/ui/card";
import { isInvoiceLocked } from "@/lib/invoices/status";
import { invoiceNumberLabel } from "@/lib/invoices/format";
import { projectNumberLabel } from "@/lib/jobs/number";
import { InvoiceHeaderForm } from "./invoice-header-form";

export default async function EditInvoicePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;

  const { data: invoice, error } = await supabase
    .from("invoices")
    .select("id, number, status, invoice_date, due_date, tax_rate, message, clients(name), jobs(title, project_number)")
    .eq("id", id)
    .maybeSingle();

  if (error) throw new Error(error.message);
  if (!invoice) notFound();
  // A void invoice can't be edited.
  if (isInvoiceLocked(invoice.status)) redirect(`/invoices/${id}`);

  return (
    <div className="max-w-lg">
      <h1 className="mb-6 text-xl font-semibold text-gray-900">
        Edit Invoice {invoiceNumberLabel(invoice.number)}
      </h1>
      <Card>
        <InvoiceHeaderForm
          invoice={{ ...invoice, tax_rate: Number(invoice.tax_rate) }}
          clientName={invoice.clients?.name ?? "—"}
          projectLabel={
            invoice.jobs
              ? `${projectNumberLabel(invoice.jobs.project_number)} ${invoice.jobs.title}`
              : "None (maintenance invoice)"
          }
        />
      </Card>
    </div>
  );
}
