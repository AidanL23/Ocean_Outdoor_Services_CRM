import Link from "next/link";
import { notFound } from "next/navigation";
import { supabase } from "@/lib/supabase/server";
import { Card, CardTitle } from "@/components/ui/card";
import { Input, Textarea, Label, FieldGroup } from "@/components/ui/field";
import { Button, LinkButton } from "@/components/ui/button";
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
      <div className="mb-6 flex items-start justify-between">
        <div>
          <h1 className="text-xl font-semibold text-gray-900">{client.name}</h1>
          <div className="mt-1 flex flex-wrap items-center gap-2 text-sm text-gray-500">
            <ClientStatusBadge status={client.status} />
            <LastContactBadge
              lastContactAt={lastContact?.last_contact_at ?? null}
              clientStatus={client.status}
              thresholds={thresholds}
              now={new Date()}
            />
            {client.phone && <span>{client.phone}</span>}
            {client.email && <span>{client.email}</span>}
          </div>
        </div>
        <div className="flex gap-2">
          <LinkButton href={`/invoices/new?client_id=${client.id}`} variant="primary">
            New Invoice
          </LinkButton>
          <LinkButton href={`/clients/${client.id}/edit`} variant="secondary">
            Edit
          </LinkButton>
        </div>
      </div>

      <div className="grid gap-6 md:grid-cols-2">
        <Card>
          <CardTitle>Properties</CardTitle>
          <ul className="mb-4 space-y-2">
            {properties && properties.length > 0 ? (
              properties.map((p) => (
                <li key={p.id} className="flex items-start justify-between gap-2 text-sm text-gray-700">
                  <div>
                    <div className="font-medium">{p.address}</div>
                    {p.site_instructions && (
                      <div className="text-gray-500">{p.site_instructions}</div>
                    )}
                  </div>
                  <Link
                    href={`/clients/${client.id}/properties/${p.id}/edit`}
                    className="text-emerald-700 hover:underline"
                  >
                    Edit
                  </Link>
                </li>
              ))
            ) : (
              <li className="text-sm text-gray-500">No properties yet.</li>
            )}
          </ul>
          <form action={addProperty.bind(null, client.id)} className="space-y-2">
            <FieldGroup>
              <Label htmlFor="address">Add Property — Address</Label>
              <Input id="address" name="address" required />
            </FieldGroup>
            <FieldGroup>
              <Label htmlFor="site_instructions">Site Instructions</Label>
              <Textarea id="site_instructions" name="site_instructions" rows={2} />
            </FieldGroup>
            <Button type="submit" variant="secondary">
              Add Property
            </Button>
          </form>
        </Card>

        <Card>
          <CardTitle>Service Agreements</CardTitle>
          <ul className="mb-4 space-y-2">
            {agreements.length > 0 ? (
              agreements.map((a) => (
                <li key={a.id} className="flex items-start justify-between gap-2 text-sm">
                  <div>
                    <Link
                      href={`/agreements/${a.id}`}
                      className="font-medium text-emerald-700 hover:underline"
                    >
                      {a.service_types?.name ?? "Agreement"}
                    </Link>{" "}
                    <span className="text-gray-900">
                      {agreementPriceLabel({
                        ...a,
                        partPrices: a.agreement_schedule_parts.map((p) => Number(p.price_per_visit)),
                      })}
                    </span>
                    <div className="text-gray-500">
                      {formatDate(a.start_date)} – {formatDate(a.end_date)}
                    </div>
                  </div>
                  <AgreementStatusBadge status={a.status} />
                </li>
              ))
            ) : (
              <li className="text-sm text-gray-500">No agreements yet.</li>
            )}
          </ul>
          <LinkButton href={`/agreements/new?client_id=${client.id}`} variant="secondary">
            New Agreement
          </LinkButton>
        </Card>

        <Card>
          <CardTitle>Projects</CardTitle>
          <ul className="mb-4 space-y-2">
            {jobs && jobs.length > 0 ? (
              jobs.map((job) => (
                <li key={job.id} className="flex items-center justify-between text-sm">
                  <Link
                    href={`/projects/${job.id}`}
                    className="font-medium text-emerald-700 hover:underline"
                  >
                    <span className="text-gray-500">{projectNumberLabel(job.project_number)}</span> {job.title}
                  </Link>
                  <StatusBadge status={job.status} />
                </li>
              ))
            ) : (
              <li className="text-sm text-gray-500">No projects yet.</li>
            )}
          </ul>
          <LinkButton href={`/projects/new?client_id=${client.id}`} variant="secondary">
            New Project
          </LinkButton>
        </Card>

        <Card>
          <CardTitle>Estimates</CardTitle>
          <ul className="space-y-2">
            {estimates.length > 0 ? (
              estimates.map((est) => (
                <li key={est.id} className="flex items-center justify-between gap-2 text-sm">
                  <Link href={`/estimates/${est.id}`} className="font-medium text-emerald-700 hover:underline">
                    {invoiceNumberLabel(est.number)}
                    {est.title && <span className="font-normal text-gray-600"> {est.title}</span>}
                  </Link>
                  <StatusBadge status={est.status} />
                </li>
              ))
            ) : (
              <li className="text-sm text-gray-500">No estimates yet. Make one from a project&apos;s page.</li>
            )}
          </ul>
        </Card>

        <Card>
          <CardTitle>Invoices</CardTitle>
          <ul className="space-y-2">
            {realInvoices.length > 0 ? (
              realInvoices.map((inv) => (
                <li key={inv.id} className="flex items-center justify-between text-sm">
                  <Link
                    href={`/invoices/${inv.id}`}
                    className="font-medium text-emerald-700 hover:underline"
                  >
                    {invoiceNumberLabel(inv.number)}
                  </Link>
                  <StatusBadge status={inv.status} />
                </li>
              ))
            ) : (
              <li className="text-sm text-gray-500">No invoices yet.</li>
            )}
          </ul>
        </Card>

        <Card>
          <CardTitle>Saved PDFs (as sent)</CardTitle>
          <SentDocuments files={savedPdfs} />
        </Card>

        <Card>
          <CardTitle>Activity Log</CardTitle>
          <ActivityNotes notes={notes} />
          <ActivityNoteForm action={addActivityNote.bind(null, client.id, null)} />
        </Card>
      </div>
    </div>
  );
}
