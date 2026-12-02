import Link from "next/link";
import { notFound } from "next/navigation";
import { supabase } from "@/lib/supabase/server";
import { Card, CardTitle } from "@/components/ui/card";
import { Button, LinkButton } from "@/components/ui/button";
import { StatusBadge } from "@/components/ui/status-badge";
import { Table, Thead, Th } from "@/components/ui/table";
import { lineComputations, invoiceTotals, formatCurrency } from "@/lib/invoices/calc";
import { isInvoiceLocked, invoiceStatusLabel } from "@/lib/invoices/status";
import { calendarDate } from "@/lib/contact/last-contact";
import { formatDate } from "@/lib/agreements/schedule";
import { APP_TIME_ZONE } from "@/lib/time-zone";
import { AddLineItemForm, InvoiceStatusControls, LineItemRow } from "./invoice-controls";
import { invoiceNumberLabel } from "@/lib/invoices/format";
import { projectNumberLabel } from "@/lib/jobs/number";

export default async function InvoiceDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;

  const { data: invoice } = await supabase
    .from("invoices")
    .select("*, clients(id, name), jobs(id, title, project_number)")
    .eq("id", id)
    .single();

  if (!invoice) notFound();

  const { data: lineItems } = await supabase
    .from("invoice_line_items")
    .select("*")
    .eq("invoice_id", id)
    .order("sort_order")
    .order("created_at");

  const items = lineItems ?? [];
  const locked = isInvoiceLocked(invoice.status);
  const totals = invoiceTotals(
    items.map((i) => ({
      qty: Number(i.qty),
      unit_price: Number(i.unit_price),
      discount_pct: Number(i.discount_pct),
    })),
    Number(invoice.tax_rate)
  );

  return (
    <div>
      <div className="mb-6 flex items-start justify-between">
        <div>
          <h1 className="text-xl font-semibold text-gray-900">
            Invoice {invoiceNumberLabel(invoice.number)}
          </h1>
          <div className="mt-1 flex items-center gap-2 text-sm text-gray-500">
            <StatusBadge status={invoice.status} />
            {invoice.clients && (
              <Link href={`/clients/${invoice.clients.id}`} className="hover:underline">
                {invoice.clients.name}
              </Link>
            )}
            {invoice.jobs && (
              <Link href={`/projects/${invoice.jobs.id}`} className="hover:underline">
                · {projectNumberLabel(invoice.jobs.project_number)} {invoice.jobs.title}
              </Link>
            )}
          </div>
        </div>
        <div className="flex flex-wrap items-start justify-end gap-2">
          <a href={`/api/invoices/${invoice.id}/docx`}>
            <Button type="button" variant="secondary">
              Download .docx
            </Button>
          </a>
          {!locked && (
            <LinkButton href={`/invoices/${invoice.id}/edit`} variant="secondary">
              Edit
            </LinkButton>
          )}
          <InvoiceStatusControls
            invoiceId={invoice.id}
            status={invoice.status}
            today={calendarDate(new Date(), APP_TIME_ZONE)}
          />
        </div>
      </div>

      {invoice.status_reason && (
        <p className="mb-4 rounded-md border border-gray-200 bg-gray-50 px-4 py-2 text-sm text-gray-700">
          {invoiceStatusLabel(invoice.status)}
          {invoice.status_date && ` on ${formatDate(invoice.status_date)}`}: {invoice.status_reason}
          {locked && " · A void invoice can't be edited. Make a new invoice if it's needed."}
        </p>
      )}

      <div className="mb-4 text-sm text-gray-500">
        Invoice Date: {invoice.invoice_date} {invoice.due_date && `· Due: ${invoice.due_date}`}
      </div>

      <Card className="mb-6">
        <CardTitle>Line Items</CardTitle>
        {items.length > 0 ? (
          <Table>
            <Thead>
              <Th>Date</Th>
              <Th>Description</Th>
              <Th>Action</Th>
              <Th>Qty</Th>
              <Th>Unit Price</Th>
              <Th>Pretax/Gross</Th>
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
                    invoiceId={invoice.id}
                    itemId={item.id}
                    locked={locked}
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
          <p className="mb-4 text-sm text-gray-500">No line items yet.</p>
        )}

        {!locked && <AddLineItemForm invoiceId={invoice.id} />}
      </Card>

      <Card className="max-w-sm ml-auto">
        <CardTitle>Totals</CardTitle>
        <dl className="space-y-1 text-sm">
          <div className="flex justify-between">
            <dt className="text-gray-500">Net Price</dt>
            <dd className="text-gray-900">{formatCurrency(totals.netPrice)}</dd>
          </div>
          <div className="flex justify-between">
            <dt className="text-gray-500">Discount</dt>
            <dd className="text-gray-900">-{formatCurrency(totals.discountTotal)}</dd>
          </div>
          <div className="flex justify-between">
            <dt className="text-gray-500">Tax ({(Number(invoice.tax_rate) * 100).toFixed(2)}%)</dt>
            <dd className="text-gray-900">{formatCurrency(totals.tax)}</dd>
          </div>
          <div className="flex justify-between border-t border-gray-200 pt-1 font-semibold">
            <dt>Total Price</dt>
            <dd>{formatCurrency(totals.totalPrice)}</dd>
          </div>
          <div className="flex justify-between font-semibold text-emerald-700">
            <dt>Amount Due</dt>
            <dd>{formatCurrency(totals.amountDue)}</dd>
          </div>
        </dl>
      </Card>
    </div>
  );
}
