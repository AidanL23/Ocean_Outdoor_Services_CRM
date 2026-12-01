import { notFound } from "next/navigation";
import { supabase } from "@/lib/supabase/server";
import { archiveJob, deleteJob, updateJob } from "@/app/jobs/actions";
import { Card, CardTitle } from "@/components/ui/card";
import { Input, Textarea, Select, Label, FieldGroup } from "@/components/ui/field";
import { Button } from "@/components/ui/button";
import { ConfirmButton } from "@/components/ui/confirm-button";
import { SubmitButton } from "@/components/ui/submit-button";
import { ARCHIVED_JOB_STATUS, JOB_STATUSES } from "@/lib/jobs/status";

export default async function EditJobPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;

  const [{ data: job }, { data: properties }, { data: invoices, error: invoicesError }] =
    await Promise.all([
      supabase.from("jobs").select("*").eq("id", id).single(),
      supabase.from("properties").select("id, address").order("address"),
      supabase.from("invoices").select("invoice_number").eq("job_id", id).order("invoice_number"),
    ]);

  if (!job) notFound();
  if (invoicesError) throw new Error(invoicesError.message);

  const invoiceNumbers = invoices.map((i) => `#${i.invoice_number}`).join(", ");

  return (
    <div className="max-w-lg">
      <h1 className="mb-6 text-xl font-semibold text-gray-900">Edit Job</h1>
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
              {properties?.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.address}
                </option>
              ))}
            </Select>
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
            <Label htmlFor="scope_of_work">Scope of Work</Label>
            <Textarea
              id="scope_of_work"
              name="scope_of_work"
              rows={3}
              defaultValue={job.scope_of_work ?? ""}
            />
          </FieldGroup>
          <Button type="submit">Save Changes</Button>
        </form>
      </Card>

      <Card className="mt-6">
        <CardTitle>Delete Job</CardTitle>
        {invoices.length > 0 ? (
          <div className="space-y-3">
            <p className="text-sm text-gray-600">
              Invoice {invoiceNumbers} {invoices.length === 1 ? "uses" : "use"} this job, so it
              can&apos;t be deleted.{" "}
              {job.status === ARCHIVED_JOB_STATUS
                ? "It's archived, so it's already hidden from the jobs list."
                : "Archive it instead: it's hidden from the jobs list but stays on the client page and the invoice."}
            </p>
            {job.status !== ARCHIVED_JOB_STATUS && (
              <form action={archiveJob.bind(null, job.id)}>
                <SubmitButton variant="secondary" pendingLabel="Archiving…">
                  Archive job
                </SubmitButton>
              </form>
            )}
          </div>
        ) : (
          <ConfirmButton
            action={deleteJob.bind(null, job.id)}
            label="Delete job"
            question={`Delete ${job.title}? Its notes stay on the client. This can't be undone.`}
            confirmLabel="Delete job"
          />
        )}
      </Card>
    </div>
  );
}
