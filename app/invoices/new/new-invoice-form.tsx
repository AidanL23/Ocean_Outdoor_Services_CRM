"use client";

import { useActionState, useState } from "react";
import { Input, Textarea, Select, Label, FieldGroup } from "@/components/ui/field";
import { Button } from "@/components/ui/button";
import { createInvoice, type InvoiceFormState } from "@/app/invoices/actions";
import { keepOnError, type Kept } from "@/lib/form-state";
import { addDays, isYmd } from "@/lib/agreements/schedule";

type Project = { id: string; title: string; client_id: string | null; project_number: number };

/**
 * A new invoice. The project list only shows the chosen client's projects. With a
 * project it's numbered after it (P1087); with none it's a maintenance invoice (M number).
 */
export function NewInvoiceForm({
  clients,
  projects,
  defaults,
}: {
  clients: { id: string; name: string }[];
  projects: Project[];
  defaults: {
    client_id: string;
    job_id: string;
    invoice_date: string;
    due_date: string;
    due_days: number;
    tax_rate: number;
    /** The invoice message from settings. */
    message: string;
  };
}) {
  const [clientId, setClientId] = useState(defaults.client_id);
  const [jobId, setJobId] = useState(
    projects.some((p) => p.id === defaults.job_id && p.client_id === defaults.client_id) ? defaults.job_id : ""
  );
  const [state, formAction, pending] = useActionState(
    (prev: Kept<InvoiceFormState>, formData: FormData) => keepOnError(createInvoice(prev, formData), formData),
    { error: null } as Kept<InvoiceFormState>
  );
  const v = state.values;
  const clientProjects = projects.filter((p) => p.client_id === clientId);

  // The due date follows the invoice date (due days from settings) until it's set by hand.
  const [invoiceDate, setInvoiceDate] = useState(defaults.invoice_date);
  const [dueDate, setDueDate] = useState(defaults.due_date);
  const [dueDateChosen, setDueDateChosen] = useState(false);

  function chooseInvoiceDate(date: string) {
    setInvoiceDate(date);
    // Not while the year is still being typed (0002-12-20, 0020-12-20, ...).
    if (!dueDateChosen && isYmd(date) && /^[1-9]/.test(date)) setDueDate(addDays(date, defaults.due_days));
  }

  function chooseClient(id: string) {
    setClientId(id);
    // A project belongs to one client, so a client change clears it.
    if (!projects.some((p) => p.id === jobId && p.client_id === id)) setJobId("");
  }

  return (
    <form action={formAction}>
      <FieldGroup>
        <Label htmlFor="client_id">Client</Label>
        <Select id="client_id" name="client_id" required value={clientId} onChange={(e) => chooseClient(e.target.value)}>
          <option value="" disabled>
            Select a client
          </option>
          {clients.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </Select>
      </FieldGroup>
      <FieldGroup>
        <Label htmlFor="job_id">Project</Label>
        <Select id="job_id" name="job_id" value={jobId} onChange={(e) => setJobId(e.target.value)}>
          <option value="">No project (maintenance invoice, M number)</option>
          {clientProjects.map((p) => (
            <option key={p.id} value={p.id}>
              P{p.project_number} {p.title}
            </option>
          ))}
        </Select>
        <p className="mt-1 text-xs text-gray-500">The client and project can&apos;t be changed after the invoice is created.</p>
      </FieldGroup>
      <FieldGroup>
        <Label htmlFor="invoice_date">Invoice Date</Label>
        <Input
          id="invoice_date"
          name="invoice_date"
          type="date"
          required
          value={invoiceDate}
          onChange={(e) => chooseInvoiceDate(e.target.value)}
        />
      </FieldGroup>
      <FieldGroup>
        <Label htmlFor="due_date">Due Date</Label>
        <Input
          id="due_date"
          name="due_date"
          type="date"
          value={dueDate}
          onChange={(e) => {
            setDueDate(e.target.value);
            setDueDateChosen(true);
          }}
        />
      </FieldGroup>
      <FieldGroup>
        <Label htmlFor="tax_rate">Tax Rate (0.07 = 7%)</Label>
        <Input
          id="tax_rate"
          name="tax_rate"
          type="number"
          step="0.0001"
          min="0"
          max="1"
          required
          defaultValue={v?.tax_rate ?? defaults.tax_rate}
        />
      </FieldGroup>
      <FieldGroup>
        <Label htmlFor="message">Message</Label>
        <Textarea id="message" name="message" rows={2} defaultValue={v?.message ?? defaults.message} />
      </FieldGroup>
      <div className="flex items-center gap-3">
        <Button type="submit" disabled={pending}>
          {pending ? "Creating…" : "Create Invoice"}
        </Button>
        <p aria-live="polite" className="text-sm text-red-700">
          {state.error}
        </p>
      </div>
    </form>
  );
}
