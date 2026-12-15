import { notFound } from "next/navigation";
import { supabase } from "@/lib/supabase/server";
import { Card, CardTitle, CardRows } from "@/components/ui/card";
import { PageHeader, BackLink } from "@/components/ui/page-header";
import { AddPanel } from "@/components/ui/add-panel";
import { LinkButton } from "@/components/ui/button";
import { ActivityNotes, ActivityNoteForm, ACTIVITY_NOTE_COLUMNS } from "@/components/activity-log";
import { StatusBadge } from "@/components/ui/status-badge";
import { addActivityNote } from "@/app/clients/actions";
import { archiveJob, unarchiveJob } from "@/app/projects/actions";
import { SubmitButton } from "@/components/ui/submit-button";
import { ARCHIVED_JOB_STATUS } from "@/lib/jobs/status";
import { projectNumberLabel } from "@/lib/jobs/number";
import { documentLabel } from "@/lib/documents/paths";
import { listedDocument } from "@/lib/invoices/owed";
import { calendarDate } from "@/lib/contact/last-contact";
import { APP_TIME_ZONE } from "@/lib/time-zone";
import { createEstimate } from "@/app/documents/actions";
import { SentDocuments } from "@/components/sent-documents";
import { DocumentRow } from "@/components/document-row";

export default async function JobDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;

  const { data: job } = await supabase
    .from("jobs")
    .select("*, clients(id, name), properties(id, address)")
    .eq("id", id)
    .single();

  if (!job) notFound();

  const [{ data: notes }, { data: documents, error: documentsError }, { data: pdfs, error: pdfsError }] =
    await Promise.all([
      supabase
        .from("activity_logs")
        .select(ACTIVITY_NOTE_COLUMNS)
        .eq("job_id", id)
        .order("contact_date", { ascending: false })
        .order("created_at", { ascending: false }),
      supabase
        .from("invoices")
        .select(
          "id, document_type, number, title, status, invoice_date, due_date, tax_rate, invoice_line_items(qty, unit_price, discount_pct), payments(amount)"
        )
        .eq("job_id", id)
        .order("document_type")
        .order("invoice_number"),
      supabase
        .from("document_pdfs")
        .select("id, file_name, created_at, invoices!inner(job_id)")
        .eq("invoices.job_id", id)
        .order("created_at", { ascending: false }),
    ]);
  if (documentsError) throw new Error(documentsError.message);
  if (pdfsError) throw new Error(pdfsError.message);
  const today = calendarDate(new Date(), APP_TIME_ZONE);

  return (
    <div>
      <PageHeader
        back={job.clients && <BackLink href={`/clients/${job.clients.id}`}>{job.clients.name}</BackLink>}
        title={
          <>
            {projectNumberLabel(job.project_number)} <span className="font-medium text-slate-600">· {job.title}</span>
          </>
        }
        meta={
          <>
            <StatusBadge status={job.status} />
            {job.properties && <span>{job.properties.address}</span>}
          </>
        }
        actions={
          <>
            {job.clients && (
              <form action={createEstimate.bind(null, job.id)}>
                <SubmitButton pendingLabel="Creating…">New estimate</SubmitButton>
              </form>
            )}
            {job.clients && (
              <LinkButton href={`/invoices/new?client_id=${job.clients.id}&job_id=${job.id}`} variant="secondary">
                New invoice
              </LinkButton>
            )}
            <LinkButton href={`/projects/${job.id}/edit`} variant="secondary">
              Edit project
            </LinkButton>
            <form action={(job.status === ARCHIVED_JOB_STATUS ? unarchiveJob : archiveJob).bind(null, job.id)}>
              <SubmitButton variant="quiet" pendingLabel="Saving…">
                {job.status === ARCHIVED_JOB_STATUS ? "Unarchive" : "Archive"}
              </SubmitButton>
            </form>
          </>
        }
      />

      <div className="flex flex-wrap items-start gap-4">
        <div className="flex min-w-0 flex-[999_1_460px] flex-col gap-4">
          <Card>
            <CardTitle>Scope of work</CardTitle>
            <p className="text-slate-700">{job.scope_of_work || "No scope of work recorded."}</p>
          </Card>

          <Card>
            <CardTitle>Estimates and invoices</CardTitle>
            {documents.length > 0 ? (
              <CardRows>
                {documents.map((d) => (
                  <DocumentRow
                    key={d.id}
                    id={d.id}
                    type={d.document_type}
                    number={d.number}
                    title={d.title ? `${documentLabel(d.document_type)} · ${d.title}` : documentLabel(d.document_type)}
                    listed={listedDocument(d, today)}
                  />
                ))}
              </CardRows>
            ) : (
              <p className="text-slate-600">None yet.</p>
            )}
          </Card>

          <Card>
            <CardTitle>Saved PDFs (as sent)</CardTitle>
            <SentDocuments files={pdfs} />
          </Card>
        </div>

        <div className="flex min-w-0 flex-[1_1_320px] flex-col gap-4">
          <Card>
            <AddPanel
              title="Activity"
              addLabel="Add note"
              form={<ActivityNoteForm action={addActivityNote.bind(null, job.client_id!, job.id)} />}
            >
              <ActivityNotes notes={notes} />
            </AddPanel>
          </Card>
        </div>
      </div>
    </div>
  );
}
