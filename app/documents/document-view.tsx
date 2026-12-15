import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { supabase } from "@/lib/supabase/server";
import { Card, CardTitle, CardRows, CardRow, tapLinkClasses } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import { LinkButton, buttonClasses } from "@/components/ui/button";
import { PageHeader, BackLink } from "@/components/ui/page-header";
import { Toolbar, ToolbarSpacer } from "@/components/ui/toolbar";
import { AddPanel } from "@/components/ui/add-panel";
import { StatusBadge } from "@/components/ui/status-badge";
import { ConfirmButton } from "@/components/ui/confirm-button";
import { SubmitButton } from "@/components/ui/submit-button";
import { SentDocuments } from "@/components/sent-documents";
import {
  isInvoiceLocked,
  invoiceStatusLabel,
  DRAFT_ESTIMATE_STATUS,
  DRAFT_INVOICE_STATUS,
  type DocumentType,
} from "@/lib/invoices/status";
import { deleteDraftInvoice } from "@/app/invoices/actions";
import { calendarDate } from "@/lib/contact/last-contact";
import { formatDate } from "@/lib/agreements/schedule";
import { APP_TIME_ZONE } from "@/lib/time-zone";
import { invoiceNumberLabel } from "@/lib/invoices/format";
import { isOverdue } from "@/lib/invoices/owed";
import { projectNumberLabel } from "@/lib/jobs/number";
import { documentTotals, formatMoney, formatTaxRate } from "@/lib/documents/totals";
import { documentLabel, documentPath } from "@/lib/documents/paths";
import { InvoiceStatusControls } from "@/app/invoices/[id]/invoice-controls";
import { createInvoiceFromEstimate, deleteEstimate, deletePayment } from "./actions";
import { AddPaymentForm, EstimateStatusControls, FinaliseInvoiceButton, SaveSentCopyButton } from "./document-controls";

function TotalRow({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className={strong ? "flex justify-between gap-2 py-1.5 text-base font-bold" : "flex justify-between gap-2 py-1.5"}>
      <dt className={strong ? undefined : "text-slate-600"}>{label}</dt>
      <dd className="tabular-nums">{value}</dd>
    </div>
  );
}

/**
 * An estimate's or invoice's page: its status and actions, payments and totals, saved PDFs,
 * a preview of the document and (for an estimate) deleting it. Its details and lines are
 * changed on its edit page. `type` is the route's type: an estimate opened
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
  // A draft maintenance invoice: no number yet, so it can't be sent or paid, and it can be deleted.
  const draftInvoice = !estimate && doc.status === DRAFT_INVOICE_STATUS;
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

  // Edit, Download PDF and Save sent copy, in the middle of every toolbar.
  const documentButtons = (
    <>
      {!locked && (
        <LinkButton href={`${documentPath(type, doc.id)}/edit`} variant="secondary">
          Edit
        </LinkButton>
      )}
      {!draftInvoice && (
        <>
          {/* A plain link: a Next.js <Link> to a download leaves the router on the PDF's
              address, and the page's server actions then post there and never finish. */}
          <a href={`/api/documents/${doc.id}/pdf?download=1`} className={buttonClasses("secondary")}>
            Download PDF
          </a>
          <SaveSentCopyButton documentId={doc.id} isDraftEstimate={estimate && doc.status === DRAFT_ESTIMATE_STATUS} />
        </>
      )}
    </>
  );

  return (
    <div>
      <PageHeader
        back={
          doc.jobs ? (
            <BackLink href={`/projects/${doc.jobs.id}`}>
              {projectNumberLabel(doc.jobs.project_number)} {doc.jobs.title}
            </BackLink>
          ) : (
            doc.clients && <BackLink href={`/clients/${doc.clients.id}`}>{doc.clients.name}</BackLink>
          )
        }
        title={
          <>
            {draftInvoice ? "Draft invoice" : `${label} ${invoiceNumberLabel(doc.number)}`}
            {doc.title && <span className="font-medium text-slate-600"> · {doc.title}</span>}
          </>
        }
        meta={
          <>
            {/* "Overdue" in place of "Unpaid" when it is, as on every list (the status buttons below keep Unpaid). */}
            <StatusBadge
              status={
                isOverdue({ status: doc.status, due_date: doc.due_date, amountDue: totals.amountDue, paymentCount: paid.length }, today)
                  ? "overdue"
                  : doc.status
              }
            />
            {/* The back link above names the project, or the client when there is none. */}
            {doc.jobs && doc.clients && (
              <Link href={`/clients/${doc.clients.id}`} className={cn(tapLinkClasses, "text-primary hover:underline")}>
                {doc.clients.name}
              </Link>
            )}
            {fromEstimate.data && (
              <Link href={`/estimates/${fromEstimate.data.id}`} className="text-primary hover:underline">
                From estimate {invoiceNumberLabel(fromEstimate.data.number)}
              </Link>
            )}
            <span>
              {label} date: {formatDate(doc.invoice_date)}
              {doc.due_date && ` · ${estimate ? "Good until" : "Due"}: ${formatDate(doc.due_date)}`}
            </span>
            {estimate && doc.due_date && doc.due_date < today && doc.status === "sent" && (
              <span className="text-amber-800">Past its good-until date: mark it expired?</span>
            )}
            {madeInvoices.length > 0 && (
              <span>
                {"Invoiced as "}
                {madeInvoices.map((inv, i) => (
                  <span key={inv.id}>
                    {i > 0 && ", "}
                    <Link href={`/invoices/${inv.id}`} className="text-primary hover:underline">
                      {invoiceNumberLabel(inv.number)}
                    </Link>
                  </span>
                ))}
              </span>
            )}
          </>
        }
      />

      {draftInvoice ? (
        <Toolbar>
          <FinaliseInvoiceButton invoiceId={doc.id} />
          {documentButtons}
        </Toolbar>
      ) : estimate ? (
        <Toolbar>
          {doc.status !== "declined" && madeInvoices.length === 0 && (
            <form action={createInvoiceFromEstimate.bind(null, doc.id)}>
              <SubmitButton pendingLabel="Creating…">Create invoice</SubmitButton>
            </form>
          )}
          {documentButtons}
          <ToolbarSpacer />
          <EstimateStatusControls estimateId={doc.id} status={doc.status} />
        </Toolbar>
      ) : (
        <InvoiceStatusControls invoiceId={doc.id} status={doc.status} today={today}>
          {documentButtons}
        </InvoiceStatusControls>
      )}

      {doc.status_reason && (
        <p className="mb-4 rounded-xl border border-line bg-white px-4 py-3 text-slate-700">
          {invoiceStatusLabel(doc.status)}
          {doc.status_date && ` on ${formatDate(doc.status_date)}`}: {doc.status_reason}
          {locked && " · A void invoice can't be edited. Make a new invoice if it's needed."}
        </p>
      )}

      <div className="mb-4 grid gap-4 md:grid-cols-[repeat(auto-fit,minmax(300px,1fr))]">
        {!draftInvoice && (
        <Card>
          <AddPanel
            title={estimate ? "Deposit received" : "Payments"}
            addLabel={estimate ? "Record deposit" : "Record payment"}
            canAdd={!locked && madeInvoices.length === 0}
            form={<AddPaymentForm documentId={doc.id} today={today} isEstimate={estimate} />}
          >
            {paid.length > 0 ? (
              <CardRows>
                {paid.map((p) => (
                  <CardRow key={p.id} className="items-start">
                    <div className="min-w-0">
                      <span className="font-semibold">{formatMoney(Number(p.amount))}</span>{" "}
                      <span className="text-slate-600">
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
                        size="sm"
                      />
                    )}
                  </CardRow>
                ))}
              </CardRows>
            ) : (
              <p className="text-slate-600">{estimate ? "No deposit recorded." : "No payments recorded."}</p>
            )}
            {estimate && (
              <p className="mt-2 text-xs text-slate-600">
                A deposit recorded here moves to the invoice created from this estimate, where it&apos;s subtracted.
              </p>
            )}
            {madeInvoices.length > 0 && (
              <p className="mt-2 text-xs text-slate-600">Record further payments on the invoice.</p>
            )}
          </AddPanel>
        </Card>
        )}

        <Card>
          <CardTitle>Totals</CardTitle>
          <dl className="divide-y divide-slate-200 border-t border-slate-200">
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

      {!draftInvoice && (
      <Card className="mb-4">
        <CardTitle>Saved PDFs (as sent)</CardTitle>
        <SentDocuments
          files={pdfs.data ?? []}
          empty={`None yet. "Save sent copy" stores the PDF as it is now${estimate ? " and marks a draft estimate sent" : ""}.`}
        />
      </Card>
      )}

      <Card className="mb-4">
        <CardTitle>Preview</CardTitle>
        <iframe
          src={`/api/documents/${doc.id}/html`}
          title={`${label} ${invoiceNumberLabel(doc.number)} preview`}
          className="h-[1100px] w-full rounded-lg border border-slate-200"
        />
      </Card>

      {draftInvoice && (
        <Card>
          <CardTitle>Delete draft</CardTitle>
          <ConfirmButton
            action={deleteDraftInvoice.bind(null, doc.id)}
            label="Delete draft"
            question="Delete this draft invoice and its lines? The visits, extras and monthly charges on it can be drafted again."
            confirmLabel="Delete draft"
          />
        </Card>
      )}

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
            <p className="text-slate-600">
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
