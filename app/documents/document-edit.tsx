import { PageHeader, BackLink } from "@/components/ui/page-header";
import { notFound, redirect } from "next/navigation";
import { supabase } from "@/lib/supabase/server";
import { getCompanySettings } from "@/lib/settings";
import { Card, CardTitle } from "@/components/ui/card";
import { Table, Thead, Th } from "@/components/ui/table";
import { lineComputations, formatCurrency } from "@/lib/invoices/calc";
import { isInvoiceLocked, DRAFT_INVOICE_STATUS, type DocumentType } from "@/lib/invoices/status";
import { invoiceNumberLabel } from "@/lib/invoices/format";
import { projectNumberLabel } from "@/lib/jobs/number";
import { documentLabel, documentPath } from "@/lib/documents/paths";
import { AddLineItemForm, LineItemRow } from "@/app/invoices/[id]/invoice-controls";
import { DocumentDetailsForm } from "./details-form";

/** The edit page of an estimate or invoice: its details and wording, and its lines. A void invoice can't be edited. */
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

  const [{ data: items, error: linesError }, settings] = await Promise.all([
    supabase.from("invoice_line_items").select("*").eq("invoice_id", id).order("sort_order").order("created_at"),
    getCompanySettings(),
  ]);
  if (linesError) throw new Error(linesError.message);
  const estimate = type === "estimate";
  const draftInvoice = !estimate && doc.status === DRAFT_INVOICE_STATUS;

  const num = (n: number | null) => (n === null ? null : Number(n));

  return (
    <div className="max-w-[900px]">
      <PageHeader
        back={
          <BackLink href={documentPath(type, id)}>
            {draftInvoice ? "Draft invoice" : `${documentLabel(type)} ${invoiceNumberLabel(doc.number)}`}
          </BackLink>
        }
        title={draftInvoice ? "Edit draft invoice" : `Edit ${documentLabel(type).toLowerCase()} ${invoiceNumberLabel(doc.number)}`}
      />
      <Card className="mb-4">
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
          dueDays={estimate ? settings.estimate_valid_days : settings.invoice_due_days}
        />
      </Card>

      <Card>
        <CardTitle>Lines</CardTitle>
        {items.length > 0 ? (
          <Table>
            <Thead>
              <Th>Date</Th>
              <Th>Description</Th>
              <Th>Action</Th>
              <Th>Qty</Th>
              <Th>Unit price</Th>
              <Th>Pretax/gross</Th>
              <Th>Discount</Th>
              <Th>Total</Th>
              <Th />
            </Thead>
            <tbody>
              {items.map((item) => {
                const calc = lineComputations({
                  qty: Number(item.qty),
                  unit_price: Number(item.unit_price),
                  discount_pct: Number(item.discount_pct),
                });
                return (
                  <LineItemRow
                    key={item.id}
                    invoiceId={id}
                    itemId={item.id}
                    locked={false}
                    // A line billing agreement work stays: removed from a draft, the next drafting run
                    // would add it back, and a finalised invoice is voided instead.
                    removable={!(item.agreement_id || item.visit_id || item.extra_id)}
                    item={{
                      line_date: item.line_date,
                      description: item.description,
                      action: item.action,
                      qty: Number(item.qty),
                      unit_price: Number(item.unit_price),
                      discount_pct: Number(item.discount_pct),
                    }}
                    cells={[
                      item.line_date ?? "—",
                      item.description,
                      item.action ?? "—",
                      String(item.qty),
                      formatCurrency(Number(item.unit_price)),
                      formatCurrency(calc.pretaxGross),
                      `${item.discount_pct}%`,
                      formatCurrency(calc.total),
                    ]}
                  />
                );
              })}
            </tbody>
          </Table>
        ) : (
          <p className="mb-4 text-sm text-slate-600">No lines yet.</p>
        )}
        {items.some((i) => i.agreement_id || i.visit_id || i.extra_id) && (
          <p className="mt-2 text-xs text-slate-600">
            Lines billing agreement work can&apos;t be removed here. To waive a charge, set its price to 0; to take an extra
            or visit off a draft, remove the extra or undo the visit on the agreement.
          </p>
        )}
        <AddLineItemForm invoiceId={id} defaultAction={estimate ? "" : undefined} />
        <p className="mt-2 text-xs text-slate-600">
          Lines save as you add or change them. The PDF shows each line&apos;s description and total
          {estimate ? "" : " (and its date, if set)"}. For a lump sum, enter quantity 1 and the amount as the unit price.
        </p>
      </Card>
    </div>
  );
}
