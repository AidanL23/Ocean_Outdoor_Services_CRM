import { notFound, redirect } from "next/navigation";
import { supabase } from "@/lib/supabase/server";
import { Card } from "@/components/ui/card";
import { isInvoiceLocked } from "@/lib/invoices/status";
import { InvoiceHeaderForm } from "./invoice-header-form";

export default async function EditInvoicePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;

  const [{ data: invoice }, { data: clients, error: clientsError }, { data: jobs, error: jobsError }] =
    await Promise.all([
      supabase
        .from("invoices")
        .select("id, invoice_number, status, client_id, job_id, invoice_date, due_date, tax_rate, message")
        .eq("id", id)
        .maybeSingle(),
      supabase.from("clients").select("id, name").order("name"),
      supabase.from("jobs").select("id, title, client_id").order("title"),
    ]);

  if (!invoice) notFound();
  if (clientsError) throw new Error(clientsError.message);
  if (jobsError) throw new Error(jobsError.message);
  // A void invoice can't be edited.
  if (isInvoiceLocked(invoice.status)) redirect(`/invoices/${id}`);

  return (
    <div className="max-w-lg">
      <h1 className="mb-6 text-xl font-semibold text-gray-900">
        Edit Invoice #{invoice.invoice_number}
      </h1>
      <Card>
        <InvoiceHeaderForm
          invoice={{ ...invoice, tax_rate: Number(invoice.tax_rate) }}
          clients={clients}
          jobs={jobs}
        />
      </Card>
    </div>
  );
}
