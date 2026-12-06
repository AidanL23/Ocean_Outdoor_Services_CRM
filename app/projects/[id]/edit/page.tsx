import { PageHeader, BackLink } from "@/components/ui/page-header";
import { notFound } from "next/navigation";
import { supabase } from "@/lib/supabase/server";
import { archiveJob, deleteJob, updateJob } from "@/app/projects/actions";
import { Card, CardTitle } from "@/components/ui/card";
import { Input, Textarea, Select, Label, FieldGroup } from "@/components/ui/field";
import { Button } from "@/components/ui/button";
import { ConfirmButton } from "@/components/ui/confirm-button";
import { SubmitButton } from "@/components/ui/submit-button";
import { ARCHIVED_JOB_STATUS, JOB_STATUSES } from "@/lib/jobs/status";
import { invoiceNumberLabel } from "@/lib/invoices/format";
import { projectNumberLabel } from "@/lib/jobs/number";

export default async function EditJobPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;

  const [{ data: job }, { data: invoices, error: invoicesError }, estimatePayments] =
    await Promise.all([
      supabase.from("jobs").select("*").eq("id", id).single(),
      supabase
        .from("invoices")
        .select("number")
        .eq("job_id", id)
        .eq("document_type", "invoice")
        .order("invoice_number"),
      // A deposit on one of its estimates also blocks the delete (migration 008 delete_job).
      supabase
        .from("payments")
        .select("id, invoices!inner(job_id)", { count: "exact", head: true })
        .eq("invoices.job_id", id),
    ]);

  if (!job) notFound();
  if (invoicesError) throw new Error(invoicesError.message);
  if (estimatePayments.error) throw new Error(estimatePayments.error.message);
  const hasDeposit = (estimatePayments.count ?? 0) > 0;

  // Only the project's client's properties; a project with no client has none to offer.
  const { data: properties, error: propertiesError } = job.client_id
    ? await supabase.from("properties").select("id, address").eq("client_id", job.client_id).order("address")
    : { data: [], error: null };
  if (propertiesError) throw new Error(propertiesError.message);

  // A linked property that isn't the client's isn't in the list, so saving would remove it: say so.
  let otherProperty: string | null = null;
  if (job.property_id && !properties.some((p) => p.id === job.property_id)) {
    const { data, error } = await supabase.from("properties").select("address").eq("id", job.property_id).single();
    if (error) throw new Error(error.message);
    otherProperty = data.address;
  }

  const invoiceNumbers = invoices.map((i) => invoiceNumberLabel(i.number)).join(", ");

  return (
    <div className="max-w-lg">
      <PageHeader
        back={<BackLink href={`/projects/${job.id}`}>{projectNumberLabel(job.project_number)} {job.title}</BackLink>}
        title={`Edit project ${projectNumberLabel(job.project_number)}`}
      />
      <Card>
        <form action={updateJob.bind(null, job.id)}>
          <FieldGroup>
            <Label htmlFor="title">Title</Label>
            <Input id="title" name="title" required defaultValue={job.title} />
          </FieldGroup>
          <FieldGroup>
            <Label htmlFor="property_id">Property</Label>
            <Select id="property_id" name="property_id" defaultValue={job.property_id ?? ""}>
              <option value="">No property / not sure yet</option>
              {properties.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.address}
                </option>
              ))}
            </Select>
            {otherProperty && (
              <p className="mt-1 text-sm text-amber-800">
                This project is linked to {otherProperty}, which isn&apos;t one of its client&apos;s properties. Saving
                removes that link unless you choose one above.
              </p>
            )}
          </FieldGroup>
          <FieldGroup>
            <Label htmlFor="status">Status</Label>
            <Select id="status" name="status" defaultValue={job.status}>
              {JOB_STATUSES.map((s) => (
                <option key={s.value} value={s.value}>
                  {s.label}
                </option>
              ))}
            </Select>
          </FieldGroup>
          <FieldGroup>
            <Label htmlFor="scope_of_work">Scope of work</Label>
            <Textarea
              id="scope_of_work"
              name="scope_of_work"
              rows={3}
              defaultValue={job.scope_of_work ?? ""}
            />
          </FieldGroup>
          <Button type="submit">Save changes</Button>
        </form>
      </Card>

      <Card className="mt-4">
        <CardTitle>Delete project</CardTitle>
        {invoices.length > 0 || hasDeposit ? (
          <div className="space-y-3">
            <p className="text-sm text-slate-600">
              {invoices.length > 0 ? (
                <>
                  Invoice {invoiceNumbers} {invoices.length === 1 ? "uses" : "use"} this project, so it
                  can&apos;t be deleted.
                </>
              ) : (
                <>An estimate for this project has a deposit recorded, so it can&apos;t be deleted.</>
              )}{" "}
              {job.status === ARCHIVED_JOB_STATUS
                ? "It's archived, so it's already hidden from the projects list."
                : "Archive it instead: it's hidden from the projects list but stays on the client page and its documents."}
            </p>
            {job.status !== ARCHIVED_JOB_STATUS && (
              <form action={archiveJob.bind(null, job.id)}>
                <SubmitButton variant="secondary" pendingLabel="Archiving…">
                  Archive project
                </SubmitButton>
              </form>
            )}
          </div>
        ) : (
          <ConfirmButton
            action={deleteJob.bind(null, job.id)}
            label="Delete project"
            question={`Delete ${job.title}? Its estimates are deleted too; its notes stay on the client. This can't be undone.`}
            confirmLabel="Delete project"
          />
        )}
      </Card>
    </div>
  );
}
