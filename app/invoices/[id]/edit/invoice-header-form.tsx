"use client";

import { useActionState } from "react";
import { Input, Textarea, Label, FieldGroup } from "@/components/ui/field";
import { Button, LinkButton } from "@/components/ui/button";
import { updateInvoice, type InvoiceFormState } from "@/app/invoices/actions";
import { keepOnError, type Kept } from "@/lib/form-state";

type Header = {
  id: string;
  invoice_date: string;
  due_date: string | null;
  tax_rate: number;
  message: string | null;
};

/**
 * The invoice header: dates, tax rate and message. The client and project are shown but
 * can't change (the invoice's number comes from them).
 */
export function InvoiceHeaderForm({
  invoice,
  clientName,
  projectLabel,
}: {
  invoice: Header;
  clientName: string;
  projectLabel: string;
}) {
  const [state, formAction, pending] = useActionState(
    (prev: Kept<InvoiceFormState>, formData: FormData) => keepOnError(updateInvoice(invoice.id, prev, formData), formData),
    { error: null } as Kept<InvoiceFormState>
  );
  const v = state.values;

  return (
    <form action={formAction}>
      <dl className="mb-4 grid grid-cols-[6rem_1fr] gap-y-1 text-sm">
        <dt className="font-medium text-gray-700">Client</dt>
        <dd className="text-gray-900">{clientName}</dd>
        <dt className="font-medium text-gray-700">Project</dt>
        <dd className="text-gray-900">{projectLabel}</dd>
      </dl>
      <FieldGroup>
        <Label htmlFor="invoice_date">Invoice Date</Label>
        <Input id="invoice_date" name="invoice_date" type="date" required defaultValue={v?.invoice_date ?? invoice.invoice_date} />
      </FieldGroup>
      <FieldGroup>
        <Label htmlFor="due_date">Due Date</Label>
        <Input id="due_date" name="due_date" type="date" defaultValue={v?.due_date ?? invoice.due_date ?? ""} />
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
