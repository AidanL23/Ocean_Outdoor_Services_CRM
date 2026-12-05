"use client";

import { useActionState, useState } from "react";
import { Select, Label, FieldGroup } from "@/components/ui/field";
import { Button } from "@/components/ui/button";
import { createInvoice, type InvoiceFormState } from "@/app/invoices/actions";

type Project = { id: string; title: string; client_id: string | null; project_number: number };

/**
 * A new invoice: only its client and project, which fix its number. The project list only
 * shows the chosen client's projects. With a project it's numbered after it (P1087); with
 * none it's a maintenance invoice: a draft until finalised, when it gets its M number.
 * Everything else is set on its edit page.
 */
export function NewInvoiceForm({
  clients,
  projects,
  defaults,
}: {
  clients: { id: string; name: string }[];
  projects: Project[];
  defaults: { client_id: string; job_id: string };
}) {
  const [clientId, setClientId] = useState(defaults.client_id);
  const [jobId, setJobId] = useState(
    projects.some((p) => p.id === defaults.job_id && p.client_id === defaults.client_id) ? defaults.job_id : ""
  );
  const [state, formAction, pending] = useActionState(createInvoice, { error: null } as InvoiceFormState);
  const clientProjects = projects.filter((p) => p.client_id === clientId);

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
        <p className="mt-1 text-xs text-slate-600">
          The client and project set the invoice&apos;s number, so they can&apos;t be changed afterwards. The dates, tax
          rate, message and lines are set on the next page.
        </p>
      </FieldGroup>
      <div className="flex items-center gap-3">
        <Button type="submit" disabled={pending}>
          {pending ? "Creating…" : "Create invoice"}
        </Button>
        <p aria-live="polite" className="text-sm text-red-700">
          {state.error}
        </p>
      </div>
    </form>
  );
}
