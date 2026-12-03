import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { supabase } from "@/lib/supabase/server";
import { Card, CardTitle } from "@/components/ui/card";
import { LinkButton } from "@/components/ui/button";
import { StatusBadge } from "@/components/ui/status-badge";
import { Table, Thead, Th } from "@/components/ui/table";
import { ConfirmButton } from "@/components/ui/confirm-button";
import { SubmitButton } from "@/components/ui/submit-button";
import { SentDocuments } from "@/components/sent-documents";
import { lineComputations, formatCurrency } from "@/lib/invoices/calc";
import { isInvoiceLocked, invoiceStatusLabel, DRAFT_ESTIMATE_STATUS, type DocumentType } from "@/lib/invoices/status";
import { calendarDate } from "@/lib/contact/last-contact";
import { formatDate } from "@/lib/agreements/schedule";
import { APP_TIME_ZONE } from "@/lib/time-zone";
import { invoiceNumberLabel } from "@/lib/invoices/format";
import { projectNumberLabel } from "@/lib/jobs/number";
import { documentTotals, formatMoney, formatTaxRate } from "@/lib/documents/totals";
import { documentLabel, documentPath } from "@/lib/documents/paths";
import { AddLineItemForm, InvoiceStatusControls, LineItemRow } from "@/app/invoices/[id]/invoice-controls";
import { createInvoiceFromEstimate, deleteEstimate, deletePayment } from "./actions";
import { AddPaymentForm, EstimateStatusControls, SaveSentCopyButton } from "./document-controls";

function TotalRow({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className={strong ? "flex justify-between border-t border-gray-200 pt-1 font-semibold" : "flex justify-between"}>
      <dt className={strong ? undefined : "text-gray-500"}>{label}</dt>
      <dd className="text-gray-900">{value}</dd>
    </div>
  );
}

/**
 * An estimate's or invoice's page: its status and actions, details, lines, payments,
 * saved PDFs and a preview of the document. `type` is the route's type: an estimate opened
 * at /invoices/… (or the reverse) is sent to its own address.
 */
export async function DocumentView({ id, type }: { id: string; type: DocumentType }) {
  const { data: doc, error } = await supabase
    .from("invoices")
    .select("*, clients(id, name), jobs(id, title, project_number)")
    .eq("id", id)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!doc) notFound();
  if (doc.document_type !== type) redirect(documentPath(doc.document_type, id));

  const [lines, payments, pdfs, fromEstimate, invoicesMade] = await Promise.all([
    supabase.from("invoice_line_items").select("*").eq("invoice_id", id).order("sort_order").order("created_at"),
    supabase.from("payments").select("*").eq("invoice_id", id).order("payment_date").order("created_at"),
    supabase
      .from("document_pdfs")
      .select("id, file_name, created_at")
      .eq("invoice_id", id)
      .order("created_at", { ascending: false }),
    doc.estimate_id
      ? supabase.from("invoices").select("id, number").eq("id", doc.estimate_id).maybeSingle()
      : Promise.resolve({ data: null, error: null }),
    type === "estimate"
      ? supabase.from("invoices").select("id, number, status").eq("estimate_id", id).order("invoice_number")
      : Promise.resolve({ data: [], error: null }),
  ]);
  for (const r of [lines, payments, pdfs, fromEstimate, invoicesMade]) if (r.error) throw new Error(r.error.message);

  const estimate = type === "estimate";
  const label = documentLabel(type);
  const items = lines.data ?? [];
  const paid = payments.data ?? [];
  const locked = isInvoiceLocked(doc.status);
  const today = calendarDate(new Date(), APP_TIME_ZONE);
  const allowance = doc.allowance_amount === null ? null : Number(doc.allowance_amount);
  const deposit = doc.deposit_amount === null ? null : Number(doc.deposit_amount);
  const taxRate = Number(doc.tax_rate);
  const totals = documentTotals({
    lines: items.map((i) => ({ qty: Number(i.qty), unit_price: Number(i.unit_price), discount_pct: Number(i.discount_pct) })),
    taxRate,
    payments: paid.map((p) => ({ amount: Number(p.amount) })),
    allowance: estimate ? allowance : null,
    deposit: estimate ? deposit : null,
  });
  const madeInvoices = invoicesMade.data ?? [];
  const canDelete = estimate && paid.length === 0 && madeInvoices.length === 0;

  return (
    <div>
      <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold text-gray-900">
            {label} {invoiceNumberLabel(doc.number)}
            {doc.title && <span className="font-normal text-gray-600"> · {doc.title}</span>}
          </h1>
          <div className="mt-1 flex flex-wrap items-center gap-2 text-sm text-gray-500">
            <StatusBadge status={doc.status} />
            {doc.clients && (
              <Link href={`/clients/${doc.clients.id}`} className="hover:underline">
                {doc.clients.name}
              </Link>
            )}
            {doc.jobs && (
              <Link href={`/projects/${doc.jobs.id}`} className="hover:underline">
                · {projectNumberLabel(doc.jobs.project_number)} {doc.jobs.title}
              </Link>
            )}
            {fromEstimate.data && (
              <Link href={`/estimates/${fromEstimate.data.id}`} className="hover:underline">
                · from estimate {invoiceNumberLabel(fromEstimate.data.number)}
              </Link>
            )}
          </div>
        </div>
        <div className="flex flex-wrap items-start justify-end gap-2">
          {/* A plain link: a Next.js <Link> to a download leaves the router on the PDF's
              address, and the page's server actions then post there and never finish. */}
          <a
            href={`/api/documents/${doc.id}/pdf?download=1`}
            className="inline-flex items-center justify-center gap-2 rounded-md border border-gray-300 bg-white px-3 py-2 text-sm font-medium text-gray-900 transition-colors hover:bg-gray-50"
          >
            Download PDF
          </a>
          <SaveSentCopyButton documentId={doc.id} isDraftEstimate={estimate && doc.status === DRAFT_ESTIMATE_STATUS} />
          {!locked && (
            <LinkButton href={`${documentPath(type, doc.id)}/edit`} variant="secondary">
              Edit
            </LinkButton>
          )}
          {estimate && doc.status !== "declined" && madeInvoices.length === 0 && (
            <form action={createInvoiceFromEstimate.bind(null, doc.id)}>
              <SubmitButton pendingLabel="Creating…">Create invoice</SubmitButton>
            </form>
          )}
          {!estimate && (
            <InvoiceStatusControls invoiceId={doc.id} status={doc.status} today={today} />
          )}
        </div>
      </div>

      {estimate && (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-gray-500">
            {madeInvoices.length > 0 && (
              <>
                Invoiced as{" "}
                {madeInvoices.map((inv, i) => (
                  <span key={inv.id}>
                    {i > 0 && ", "}
                    <Link href={`/invoices/${inv.id}`} className="text-emerald-700 hover:underline">
                      {invoiceNumberLabel(inv.number)}
                    </Link>
                  </span>
                ))}
                .
              </>
            )}
          </p>
          <EstimateStatusControls estimateId={doc.id} status={doc.status} />
        </div>
      )}

      {doc.status_reason && (
        <p className="mb-4 rounded-md border border-gray-200 bg-gray-50 px-4 py-2 text-sm text-gray-700">
          {invoiceStatusLabel(doc.status)}
          {doc.status_date && ` on ${formatDate(doc.status_date)}`}: {doc.status_reason}
          {locked && " · A void invoice can't be edited. Make a new invoice if it's needed."}
        </p>
      )}

      <div className="mb-4 text-sm text-gray-500">
        {label} date: {formatDate(doc.invoice_date)}
        {doc.due_date && ` · ${estimate ? "Good until" : "Due"}: ${formatDate(doc.due_date)}`}
        {estimate && doc.due_date && doc.due_date < today && doc.status === "sent" && (
          <span className="ml-2 text-amber-700">Past its good-until date: mark it expired?</span>
        )}
      </div>

      <Card className="mb-6">
        <CardTitle>Lines</CardTitle>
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
                    invoiceId={doc.id}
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
          <p className="mb-4 text-sm text-gray-500">No lines yet.</p>
        )}
        {!locked && <AddLineItemForm invoiceId={doc.id} defaultAction={estimate ? "" : undefined} />}
        <p className="mt-2 text-xs text-gray-500">
          The PDF shows each line&apos;s description and total{estimate ? "" : " (and its date, if set)"}. For a lump
          sum, enter quantity 1 and the amount as the unit price.
        </p>
      </Card>

      <div className="mb-6 grid gap-6 md:grid-cols-2">
        <Card>
          <CardTitle>{estimate ? "Deposit received" : "Payments"}</CardTitle>
          {paid.length > 0 ? (
            <ul className="space-y-2">
              {paid.map((p) => (
                <li key={p.id} className="flex items-start justify-between gap-2 text-sm">
                  <div>
                    <span className="font-medium text-gray-900">{formatMoney(Number(p.amount))}</span>{" "}
                    <span className="text-gray-500">
                      on {formatDate(p.payment_date)}
                      {p.is_deposit && !estimate && " (deposit)"}
                      {p.method && ` · ${p.method}`}
                      {p.note && ` · ${p.note}`}
                    </span>
                  </div>
                  {!locked && (
                    <ConfirmButton
                      action={deletePayment.bind(null, doc.id, p.id)}
                      label="Remove"
                      question={`Remove the ${formatMoney(Number(p.amount))} payment?`}
                      confirmLabel="Remove payment"
                      className="px-2 py-1 text-xs"
                    />
                  )}
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-gray-500">{estimate ? "No deposit recorded." : "No payments recorded."}</p>
          )}
          {estimate && (
            <p className="mt-2 text-xs text-gray-500">
              A deposit recorded here moves to the invoice created from this estimate, where it&apos;s subtracted.
            </p>
          )}
          {!locked && madeInvoices.length === 0 && (
            <AddPaymentForm documentId={doc.id} today={today} isEstimate={estimate} />
          )}
          {madeInvoices.length > 0 && (
            <p className="mt-2 text-xs text-gray-500">Record further payments on the invoice.</p>
          )}
        </Card>

        <Card>
          <CardTitle>Totals</CardTitle>
          <dl className="space-y-1 text-sm">
            {taxRate > 0 && <TotalRow label="Subtotal" value={formatMoney(totals.subtotal)} />}
            {taxRate > 0 && <TotalRow label={`Tax (${formatTaxRate(taxRate)})`} value={formatMoney(totals.tax)} />}
            <TotalRow label={estimate ? "Expected project price" : "Total"} value={formatMoney(totals.total)} strong />
            {estimate ? (
              <>
                {allowance && <TotalRow label="Allowance (up to)" value={formatMoney(allowance)} />}
                {allowance && <TotalRow label="Most it can cost" value={formatMoney(totals.maxPrice)} />}
                {deposit && <TotalRow label="Deposit to begin work" value={formatMoney(deposit)} />}
                {deposit && <TotalRow label="Balance on completion" value={formatMoney(totals.balance)} />}
                {totals.paid > 0 && <TotalRow label="Deposit received" value={formatMoney(totals.paid)} />}
              </>
            ) : (
              <>
                {totals.paid > 0 && <TotalRow label="Paid" value={`−${formatMoney(totals.paid)}`} />}
                <TotalRow label="Amount due" value={formatMoney(totals.amountDue)} strong />
              </>
            )}
          </dl>
        </Card>
      </div>

      <Card className="mb-6">
        <CardTitle>Saved PDFs (as sent)</CardTitle>
        <SentDocuments
          files={pdfs.data ?? []}
          empty={`None yet. "Save sent copy" stores the PDF as it is now${estimate ? " and marks a draft estimate sent" : ""}.`}
        />
      </Card>

      <Card className="mb-6">
        <CardTitle>Preview</CardTitle>
        <iframe
          src={`/api/documents/${doc.id}/html`}
          title={`${label} ${doc.number} preview`}
          className="h-[1100px] w-full rounded border border-gray-200"
        />
      </Card>

      {estimate && (
        <Card>
          <CardTitle>Delete estimate</CardTitle>
          {canDelete ? (
            <ConfirmButton
              action={deleteEstimate.bind(null, doc.id)}
              label="Delete estimate"
              question={`Delete estimate ${doc.number} with its lines and saved PDFs? This can't be undone.`}
              confirmLabel="Delete estimate"
            />
          ) : (
            <p className="text-sm text-gray-600">
              {paid.length > 0
                ? "This estimate has a deposit recorded, so it can't be deleted. Mark it declined instead."
                : "An invoice was created from this estimate, so it can't be deleted."}
            </p>
          )}
        </Card>
      )}
    </div>
  );
}
