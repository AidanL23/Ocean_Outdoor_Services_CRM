"use client";

import { useActionState, useState } from "react";
import { Input, Textarea, Select, Label, FieldGroup } from "@/components/ui/field";
import { Button, LinkButton } from "@/components/ui/button";
import { updateInvoice, type InvoiceFormState } from "@/app/invoices/actions";
import { keepOnError, type Kept } from "@/lib/form-state";

type Header = {
  id: string;
  client_id: string;
  job_id: string | null;
  invoice_date: string;
  due_date: string | null;
  tax_rate: number;
  message: string | null;
};

/** The invoice header. The job list only shows the chosen client's jobs. */
export function InvoiceHeaderForm({
  invoice,
  clients,
  jobs,
}: {
  invoice: Header;
  clients: { id: string; name: string }[];
  jobs: { id: string; title: string; client_id: string | null }[];
}) {
  const [clientId, setClientId] = useState(invoice.client_id);
  const [jobId, setJobId] = useState(invoice.job_id ?? "");
  const [state, formAction, pending] = useActionState(
    (prev: Kept<InvoiceFormState>, formData: FormData) => keepOnError(updateInvoice(invoice.id, prev, formData), formData),
    { error: null } as Kept<InvoiceFormState>
  );
  const v = state.values;
  const clientJobs = jobs.filter((j) => j.client_id === clientId);

  function chooseClient(id: string) {
    setClientId(id);
    // A job belongs to one client, so a client change clears it.
    if (!jobs.some((j) => j.id === jobId && j.client_id === id)) setJobId("");
  }

  return (
    <form action={formAction}>
      <FieldGroup>
        <Label htmlFor="client_id">Client</Label>
        <Select
          id="client_id"
          name="client_id"
          required
          value={clientId}
          onChange={(e) => chooseClient(e.target.value)}
        >
          {clients.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </Select>
      </FieldGroup>
      <FieldGroup>
        <Label htmlFor="job_id">Job (optional)</Label>
        <Select id="job_id" name="job_id" value={jobId} onChange={(e) => setJobId(e.target.value)}>
          <option value="">No linked job</option>
          {clientJobs.map((j) => (
            <option key={j.id} value={j.id}>
              {j.title}
            </option>
          ))}
        </Select>
      </FieldGroup>
      <FieldGroup>
        <Label htmlFor="invoice_date">Invoice Date</Label>
        <Input id="invoice_date" name="invoice_date" type="date" required defaultValue={v?.invoice_date ?? invoice.invoice_date} />
      </FieldGroup>
      <FieldGroup>
        <Label htmlFor="due_date">Due Date</Label>
        <Input id="due_date" name="due_date" type="date" defaultValue={v?.due_date ?? invoice.due_date ?? ""} />
      </FieldGroup>
      <FieldGroup>
        <Label htmlFor="tax_rate">Tax Rate</Label>
        <Input
          id="tax_rate"
          name="tax_rate"
          type="number"
          step="0.0001"
          min="0"
          max="1"
          required
          defaultValue={v?.tax_rate ?? invoice.tax_rate}
        />
      </FieldGroup>
      <FieldGroup>
        <Label htmlFor="message">Message</Label>
        <Textarea id="message" name="message" rows={2} defaultValue={v?.message ?? invoice.message ?? ""} />
      </FieldGroup>
      <div className="flex items-center gap-2">
        <Button type="submit" disabled={pending}>
          {pending ? "Saving…" : "Save Changes"}
        </Button>
        <LinkButton href={`/invoices/${invoice.id}`} variant="ghost">
          Cancel
        </LinkButton>
        <p aria-live="polite" className="text-sm text-red-700">
          {state.error}
        </p>
      </div>
    </form>
  );
}
