import Link from "next/link";
import { notFound } from "next/navigation";
import { supabase } from "@/lib/supabase/server";
import { Card, CardTitle } from "@/components/ui/card";
import { LinkButton } from "@/components/ui/button";
import { ActivityNotes, ActivityNoteForm, ACTIVITY_NOTE_COLUMNS } from "@/components/activity-log";
import { StatusBadge } from "@/components/ui/status-badge";
import { addActivityNote } from "@/app/clients/actions";
import { archiveJob, unarchiveJob } from "@/app/projects/actions";
import { SubmitButton } from "@/components/ui/submit-button";
import { ARCHIVED_JOB_STATUS } from "@/lib/jobs/status";
import { projectNumberLabel } from "@/lib/jobs/number";
import { invoiceNumberLabel } from "@/lib/invoices/format";
import { documentLabel, documentPath } from "@/lib/documents/paths";
import { createEstimate } from "@/app/documents/actions";
import { SentDocuments } from "@/components/sent-documents";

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
        .select("id, document_type, number, status, invoice_date")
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

  return (
    <div>
      <div className="mb-6 flex items-start justify-between">
        <div>
          <h1 className="text-xl font-semibold text-gray-900">
            <span className="text-gray-500">{projectNumberLabel(job.project_number)}</span> {job.title}
          </h1>
          <div className="mt-1 flex items-center gap-2 text-sm text-gray-500">
            <StatusBadge status={job.status} />
            {job.clients && (
              <Link href={`/clients/${job.clients.id}`} className="hover:underline">
                {job.clients.name}
              </Link>
            )}
            {job.properties && <span>· {job.properties.address}</span>}
          </div>
        </div>
        <div className="flex gap-2">
          {job.clients && (
            <form action={createEstimate.bind(null, job.id)}>
              <SubmitButton pendingLabel="Creating…">New Estimate</SubmitButton>
            </form>
          )}
          {job.clients && (
            <LinkButton
              href={`/invoices/new?client_id=${job.clients.id}&job_id=${job.id}`}
              variant="secondary"
            >
              New Invoice
            </LinkButton>
          )}
          <LinkButton href={`/projects/${job.id}/edit`} variant="secondary">
            Edit
          </LinkButton>
          <form
            action={(job.status === ARCHIVED_JOB_STATUS ? unarchiveJob : archiveJob).bind(null, job.id)}
          >
            <SubmitButton variant="secondary" pendingLabel="Saving…">
              {job.status === ARCHIVED_JOB_STATUS ? "Unarchive" : "Archive"}
            </SubmitButton>
          </form>
        </div>
      </div>

      <div className="grid gap-6 md:grid-cols-2">
        <Card>
          <CardTitle>Scope of Work</CardTitle>
          <p className="text-sm text-gray-700">
            {job.scope_of_work || "No scope of work recorded."}
          </p>
        </Card>

        <Card>
          <CardTitle>Estimates and Invoices</CardTitle>
          <ul className="space-y-2">
            {documents.length > 0 ? (
              documents.map((d) => (
                <li key={d.id} className="flex items-center justify-between text-sm">
                  <Link href={documentPath(d.document_type, d.id)} className="font-medium text-emerald-700 hover:underline">
                    {documentLabel(d.document_type)} {invoiceNumberLabel(d.number)}
                  </Link>
                  <StatusBadge status={d.status} />
                </li>
              ))
            ) : (
              <li className="text-sm text-gray-500">None yet.</li>
            )}
          </ul>
        </Card>

        <Card>
          <CardTitle>Saved PDFs (as sent)</CardTitle>
          <SentDocuments files={pdfs} />
        </Card>

        <Card>
          <CardTitle>Activity Log</CardTitle>
          <ActivityNotes notes={notes} />
          <ActivityNoteForm action={addActivityNote.bind(null, job.client_id!, job.id)} />
        </Card>
      </div>
    </div>
  );
}
