import Link from "next/link";
import { notFound } from "next/navigation";
import { supabase } from "@/lib/supabase/server";
import {
  Card,
  CardTitle,
  CardHeader,
  CardRows,
  cardActionClasses,
  EmptyCard,
  PlainRows,
  inkLinkClasses,
  softLinkClasses,
} from "@/components/ui/card";
import { cn, plural } from "@/lib/utils";
import { PageHeader } from "@/components/ui/page-header";
import { AddPanel, CancelAdd } from "@/components/ui/add-panel";
import { SubmitButton } from "@/components/ui/submit-button";
import { Input, Textarea, Label, FieldGroup } from "@/components/ui/field";
import { LinkButton } from "@/components/ui/button";
import { RowLink } from "@/components/ui/row-link";
import { StatusBadge, ClientStatusBadge, AgreementStatusBadge } from "@/components/ui/status-badge";
import { ActivityNotes, ActivityNoteForm, ACTIVITY_NOTE_COLUMNS } from "@/components/activity-log";
import { LastContactBadge } from "@/components/last-contact";
import { DocumentRow } from "@/components/document-row";
import { addProperty, addActivityNote } from "@/app/clients/actions";
import { getContactThresholds } from "@/lib/settings";
import { agreementPriceLabel } from "@/lib/agreements/format";
import { formatDate } from "@/lib/agreements/schedule";
import { calendarDate } from "@/lib/contact/last-contact";
import { APP_TIME_ZONE } from "@/lib/time-zone";
import { formatMoney, roundCents } from "@/lib/documents/totals";
import { invoiceNumberLabel } from "@/lib/invoices/format";
import { listedDocument } from "@/lib/invoices/owed";
import { projectNumberLabel } from "@/lib/jobs/number";
import { SentDocuments } from "@/components/sent-documents";
import { PhoneLink, EmailLink, AddressLink } from "@/components/contact-links";

export const dynamic = "force-dynamic";

export default async function ClientDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;

  const [
    { data: client },
    { data: properties },
    { data: jobs },
    { data: notes },
    { data: invoices, error: invoicesError },
    { data: lastContact, error: lastContactError },
    { data: agreements, error: agreementsError },
    thresholds,
    { data: pdfs, error: pdfsError },
    { data: contractPdfs, error: contractPdfsError },
  ] = await Promise.all([
      supabase.from("clients").select("*").eq("id", id).single(),
      supabase
        .from("properties")
        .select("id, address, site_instructions")
        .eq("client_id", id)
        .order("created_at"),
      supabase
        .from("jobs")
        .select("id, project_number, title, status")
        .eq("client_id", id)
        .order("created_at", { ascending: false }),
      supabase
        .from("activity_logs")
        .select(ACTIVITY_NOTE_COLUMNS)
        .eq("client_id", id)
        .order("contact_date", { ascending: false })
        .order("created_at", { ascending: false }),
      supabase
        .from("invoices")
        .select(
          "id, document_type, number, title, status, invoice_date, due_date, tax_rate, jobs(title), invoice_line_items(qty, unit_price, discount_pct), payments(amount)"
        )
        .eq("client_id", id)
        .order("invoice_number", { ascending: false }),
      supabase
        .from("client_last_contact")
        .select("last_contact_at")
        .eq("client_id", id)
        .maybeSingle(),
      supabase
        .from("service_agreements")
        .select(
          "id, status, billing_type, start_date, end_date, monthly_price, price_per_visit, service_types(name), agreement_schedule_parts(price_per_visit)"
        )
        .eq("client_id", id)
        .order("start_date", { ascending: false }),
      getContactThresholds(),
      supabase
        .from("document_pdfs")
        .select("id, file_name, created_at, invoices!inner(client_id)")
        .eq("invoices.client_id", id)
        .order("created_at", { ascending: false }),
      supabase
        .from("document_pdfs")
        .select("id, file_name, created_at, agreement_contracts!inner(service_agreements!inner(client_id))")
        .eq("agreement_contracts.service_agreements.client_id", id)
        .order("created_at", { ascending: false }),
    ]);

  if (!client) notFound();
  if (invoicesError) throw new Error(invoicesError.message);
  if (lastContactError) throw new Error(lastContactError.message);
  if (agreementsError) throw new Error(agreementsError.message);
  if (pdfsError) throw new Error(pdfsError.message);
  if (contractPdfsError) throw new Error(contractPdfsError.message);
  // Estimates', invoices' and contracts' saved PDFs, newest first.
  const savedPdfs = [...pdfs, ...contractPdfs].sort((a, b) => b.created_at.localeCompare(a.created_at));
  const today = calendarDate(new Date(), APP_TIME_ZONE);
  const documents = invoices.map((d) => ({ ...d, listed: listedDocument(d, today) }));
  const estimates = documents.filter((d) => d.document_type === "estimate");
  const realInvoices = documents.filter((d) => d.document_type === "invoice");

  // The page's lead: what the client owes, if anything (the same rule as the dashboard).
  const owing = realInvoices.filter((d) => d.status === "unpaid" && d.listed.amountDue > 0);
  const amountDue = roundCents(owing.reduce((sum, d) => sum + d.listed.amountDue, 0));
  const overdueSince = owing
    .filter((d) => d.listed.overdue)
    .map((d) => d.due_date!)
    .sort()[0];
  const nextDue = owing
    .map((d) => d.due_date)
    .filter((d) => d !== null)
    .sort()[0];

  return (
    <div>
      <PageHeader
        title={client.name}
        badges={
          <>
            <ClientStatusBadge status={client.status} />
            <LastContactBadge
              lastContactAt={lastContact?.last_contact_at ?? null}
              clientStatus={client.status}
              thresholds={thresholds}
              now={new Date()}
            />
          </>
        }
        meta={
          (client.phone || client.email) && (
            <>
              {client.phone && <PhoneLink phone={client.phone} icon />}
              {client.email && <EmailLink email={client.email} />}
            </>
          )
        }
        actions={
          <>
            <LinkButton href={`/invoices/new?client_id=${client.id}`}>New invoice</LinkButton>
            <LinkButton href={`/clients/${client.id}/edit`} variant="secondary">
              Edit client
            </LinkButton>
          </>
        }
      />

      {/* Two columns on a laptop: the client's work on the left, properties and notes on the right.
          On a phone the columns dissolve into one list: amount due, agreements, properties, then the rest. */}
      <div className="flex flex-wrap items-start gap-6 max-md:flex-col max-md:items-stretch max-md:gap-4">
        <div className="flex min-w-0 flex-[999_1_460px] flex-col gap-4 max-md:contents">
          {amountDue > 0 && (
            <section
              aria-labelledby="amount-due-heading"
              className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-panel-edge bg-panel px-5 py-4 max-md:order-[-3]"
            >
              <div>
                <h2 id="amount-due-heading" className="font-semibold text-slate-700">
                  Amount due
                </h2>
                <div className="text-[30px] font-bold leading-tight tabular-nums">{formatMoney(amountDue)}</div>
                {overdueSince ? (
                  <div className="font-semibold text-red-900">Overdue since {formatDate(overdueSince)}</div>
                ) : (
                  nextDue && <div className="text-slate-700">Due {formatDate(nextDue)}</div>
                )}
              </div>
              {owing.length === 1 ? (
                <LinkButton href={`/invoices/${owing[0].id}`} variant="secondary">
                  Open invoice {invoiceNumberLabel(owing[0].number)}
                </LinkButton>
              ) : (
                <span className="text-slate-700">{plural(owing.length, "unpaid invoice")}, listed below</span>
              )}
            </section>
          )}

          <Card className="max-md:order-[-2]">
            <CardHeader
              title="Service agreements"
              action={
                <Link href={`/agreements/new?client_id=${client.id}`} className={cardActionClasses}>
                  + New agreement
                </Link>
              }
            />
            {agreements.length > 0 ? (
              <CardRows>
                {agreements.map((a) => (
                  <li key={a.id}>
                    <RowLink
                      href={`/agreements/${a.id}`}
                      title={a.service_types?.name ?? "Agreement"}
                      detail={`${formatDate(a.start_date)} – ${formatDate(a.end_date)}`}
                      aside={
                        <>
                          <span className="font-bold tabular-nums">
                            {agreementPriceLabel({
                              ...a,
                              partPrices: a.agreement_schedule_parts.map((p) => Number(p.price_per_visit)),
                            })}
                          </span>
                          <AgreementStatusBadge status={a.status} />
                        </>
                      }
                    />
                  </li>
                ))}
              </CardRows>
            ) : (
              <p className="text-slate-600">No agreements yet.</p>
            )}
          </Card>

          <Card>
            <CardHeader
              title="Projects"
              action={
                <Link href={`/projects/new?client_id=${client.id}`} className={cardActionClasses}>
                  + New project
                </Link>
              }
            />
            {jobs && jobs.length > 0 ? (
              <CardRows>
                {jobs.map((job) => (
                  <li key={job.id}>
                    <RowLink
                      href={`/projects/${job.id}`}
                      title={job.title}
                      detail={projectNumberLabel(job.project_number)}
                      aside={<StatusBadge status={job.status} />}
                    />
                  </li>
                ))}
              </CardRows>
            ) : (
              <p className="text-slate-600">No projects yet.</p>
            )}
          </Card>

          {estimates.length === 0 ? (
            <EmptyCard title="Estimates">No estimates yet. Make one from a project&apos;s page.</EmptyCard>
          ) : (
            <Card>
              <CardTitle>Estimates</CardTitle>
              <CardRows>
                {estimates.map((est) => (
                  <DocumentRow
                    key={est.id}
                    id={est.id}
                    type={est.document_type}
                    number={est.number}
                    title={est.title ?? est.jobs?.title ?? "Estimate"}
                    listed={est.listed}
                  />
                ))}
              </CardRows>
            </Card>
          )}

          {realInvoices.length === 0 ? (
            <EmptyCard title="Invoices">No invoices yet.</EmptyCard>
          ) : (
            <Card>
              <CardTitle>Invoices</CardTitle>
              <CardRows>
                {realInvoices.map((inv) => (
                  <DocumentRow
                    key={inv.id}
                    id={inv.id}
                    type={inv.document_type}
                    number={inv.number}
                    title={inv.title ?? inv.jobs?.title ?? "Invoice"}
                    listed={inv.listed}
                  />
                ))}
              </CardRows>
            </Card>
          )}

          {savedPdfs.length === 0 ? (
            <p className="px-5 text-slate-600">
              <span className="font-semibold text-ink">Saved PDFs (as sent)</span>&nbsp; No PDFs saved yet.
            </p>
          ) : (
            <Card>
              <CardTitle>Saved PDFs (as sent)</CardTitle>
              <SentDocuments files={savedPdfs} />
            </Card>
          )}
        </div>

        {/* Lighter than the cards on the left: no card around them. */}
        <div className="flex min-w-0 flex-[1_1_300px] flex-col gap-5 max-md:contents">
          <section className="max-md:order-[-1]">
            <AddPanel
              plain
              title="Properties"
              addLabel="Add property"
              form={
                <form action={addProperty.bind(null, client.id)} className="space-y-2">
                  <FieldGroup>
                    <Label htmlFor="address">Address</Label>
                    <Input id="address" name="address" required />
                  </FieldGroup>
                  <FieldGroup>
                    <Label htmlFor="site_instructions">Site instructions</Label>
                    <Textarea id="site_instructions" name="site_instructions" rows={2} />
                  </FieldGroup>
                  <div className="flex flex-wrap gap-2">
                    <SubmitButton pendingLabel="Adding…">Add property</SubmitButton>
                    <CancelAdd />
                  </div>
                </form>
              }
            >
              {properties && properties.length > 0 ? (
                <PlainRows>
                  {properties.map((p) => (
                    <li key={p.id} className="flex items-start justify-between gap-3 py-2.5">
                      <div className="min-w-0">
                        <AddressLink address={p.address} tone={inkLinkClasses} />
                        {p.site_instructions && <div className="text-slate-600">{p.site_instructions}</div>}
                      </div>
                      <Link
                        href={`/clients/${client.id}/properties/${p.id}/edit`}
                        className={cn(
                          "inline-flex min-h-11 min-w-11 shrink-0 justify-end py-3 font-semibold md:min-h-0 md:min-w-0 md:py-0",
                          softLinkClasses
                        )}
                        aria-label={`Edit ${p.address}`}
                      >
                        Edit
                      </Link>
                    </li>
                  ))}
                </PlainRows>
              ) : (
                <p className="text-slate-600">No properties yet.</p>
              )}
            </AddPanel>
          </section>

          <section>
            <AddPanel
              plain
              title="Activity"
              addLabel="Add note"
              form={<ActivityNoteForm action={addActivityNote.bind(null, client.id, null)} />}
            >
              <ActivityNotes notes={notes} />
            </AddPanel>
          </section>
        </div>
      </div>
    </div>
  );
}
