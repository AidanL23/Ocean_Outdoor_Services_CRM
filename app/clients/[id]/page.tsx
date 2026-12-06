import Link from "next/link";
import { notFound } from "next/navigation";
import { supabase } from "@/lib/supabase/server";
import { Card, CardTitle, CardHeader, CardRows, CardRow, cardActionClasses, tapLinkClasses, EmptyCard } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import { PageHeader } from "@/components/ui/page-header";
import { AddPanel, CancelAdd } from "@/components/ui/add-panel";
import { SubmitButton } from "@/components/ui/submit-button";
import { Input, Textarea, Label, FieldGroup } from "@/components/ui/field";
import { LinkButton } from "@/components/ui/button";
import { StatusBadge, ClientStatusBadge, AgreementStatusBadge } from "@/components/ui/status-badge";
import { ActivityNotes, ActivityNoteForm, ACTIVITY_NOTE_COLUMNS } from "@/components/activity-log";
import { LastContactBadge } from "@/components/last-contact";
import { addProperty, addActivityNote } from "@/app/clients/actions";
import { getContactThresholds } from "@/lib/settings";
import { agreementPriceLabel } from "@/lib/agreements/format";
import { formatDate } from "@/lib/agreements/schedule";
import { invoiceNumberLabel } from "@/lib/invoices/format";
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
    { data: invoices },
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
        .select("id, document_type, number, title, status, invoice_date")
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
  if (lastContactError) throw new Error(lastContactError.message);
  if (agreementsError) throw new Error(agreementsError.message);
  if (pdfsError) throw new Error(pdfsError.message);
  if (contractPdfsError) throw new Error(contractPdfsError.message);
  // Estimates', invoices' and contracts' saved PDFs, newest first.
  const savedPdfs = [...pdfs, ...contractPdfs].sort((a, b) => b.created_at.localeCompare(a.created_at));
  const estimates = (invoices ?? []).filter((d) => d.document_type === "estimate");
  const realInvoices = (invoices ?? []).filter((d) => d.document_type === "invoice");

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
              {client.phone && <PhoneLink phone={client.phone} />}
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
          On a phone the columns dissolve into one list: agreements, properties, then the rest. */}
      <div className="flex flex-wrap items-start gap-4 max-md:flex-col max-md:items-stretch">
        <div className="flex min-w-0 flex-[999_1_460px] flex-col gap-4 max-md:contents">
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
                  <CardRow key={a.id}>
                    <div className="min-w-0">
                      {/* 44px high on a phone: it leads to the areas and tasks. */}
                      <Link
                        href={`/agreements/${a.id}`}
                        className="inline-block py-3 font-semibold text-primary hover:underline md:inline md:py-0"
                      >
                        {a.service_types?.name ?? "Agreement"}
                      </Link>
                      <div className="text-slate-600">
                        {formatDate(a.start_date)} – {formatDate(a.end_date)}
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center justify-end gap-x-3 gap-y-1">
                      <span className="font-semibold">
                        {agreementPriceLabel({
                          ...a,
                          partPrices: a.agreement_schedule_parts.map((p) => Number(p.price_per_visit)),
                        })}
                      </span>
                      <AgreementStatusBadge status={a.status} />
                    </div>
                  </CardRow>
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
                  <CardRow key={job.id}>
                    <Link href={`/projects/${job.id}`} className={cn(tapLinkClasses, "text-primary hover:underline")}>
                      {projectNumberLabel(job.project_number)} · {job.title}
                    </Link>
                    <StatusBadge status={job.status} />
                  </CardRow>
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
                  <CardRow key={est.id}>
                    <span>
                      <Link href={`/estimates/${est.id}`} className={cn(tapLinkClasses, "text-primary hover:underline")}>
                        {invoiceNumberLabel(est.number)}
                      </Link>
                      {est.title && <> {est.title}</>}
                    </span>
                    <StatusBadge status={est.status} />
                  </CardRow>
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
                  <CardRow key={inv.id}>
                    <Link href={`/invoices/${inv.id}`} className={cn(tapLinkClasses, "text-primary hover:underline")}>
                      {invoiceNumberLabel(inv.number)}
                    </Link>
                    <StatusBadge status={inv.status} />
                  </CardRow>
                ))}
              </CardRows>
            </Card>
          )}

          {savedPdfs.length === 0 ? (
            <EmptyCard title="Saved PDFs (as sent)">No PDFs saved yet.</EmptyCard>
          ) : (
            <Card>
              <CardTitle>Saved PDFs (as sent)</CardTitle>
              <SentDocuments files={savedPdfs} />
            </Card>
          )}
        </div>

        <div className="flex min-w-0 flex-[1_1_320px] flex-col gap-4 max-md:contents">
          <Card className="max-md:order-[-1]">
            <AddPanel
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
                <CardRows>
                  {properties.map((p) => (
                    <CardRow key={p.id} className="items-start">
                      <div className="min-w-0">
                        <div className="font-semibold">
                          <AddressLink address={p.address} />
                        </div>
                        {p.site_instructions && <div className="text-slate-600">{p.site_instructions}</div>}
                      </div>
                      <Link
                        href={`/clients/${client.id}/properties/${p.id}/edit`}
                        className="inline-flex min-h-11 min-w-11 shrink-0 justify-end py-3 text-primary hover:underline md:min-h-0 md:min-w-0 md:py-0"
                        aria-label={`Edit ${p.address}`}
                      >
                        Edit
                      </Link>
                    </CardRow>
                  ))}
                </CardRows>
              ) : (
                <p className="text-slate-600">No properties yet.</p>
              )}
            </AddPanel>
          </Card>

          <Card>
            <AddPanel
              title="Activity"
              addLabel="Add note"
              form={<ActivityNoteForm action={addActivityNote.bind(null, client.id, null)} />}
            >
              <ActivityNotes notes={notes} />
            </AddPanel>
          </Card>
        </div>
      </div>
    </div>
  );
}
