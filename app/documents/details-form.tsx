"use client";

import { useActionState, useState } from "react";
import { Input, Textarea, Label, FieldGroup } from "@/components/ui/field";
import { Button, LinkButton } from "@/components/ui/button";
import { keepOnError, type Kept } from "@/lib/form-state";
import { PlaceholderHelp } from "@/components/placeholder-help";
import { followDueDate, isTypedDate } from "@/lib/documents/due-date";
import { updateDocument, type DocumentFormState } from "./actions";

export type DocumentDetailsValues = {
  id: string;
  document_type: "estimate" | "invoice";
  title: string | null;
  summary: string | null;
  invoice_date: string;
  due_date: string | null;
  tax_rate: number;
  payment_method_text: string | null;
  message: string | null;
  allowance_amount: number | null;
  deposit_amount: number | null;
  deposit_description: string | null;
  allowance_text: string | null;
  payment_terms_text: string | null;
  approval_text: string | null;
};

/**
 * A document's details and wording. The client, project and number are shown but can't
 * change. The wording is this document's own copy of the standard wording in settings.
 * The due (good-until) date moves with the document date while it is still `dueDays` after
 * it, as settings give; once set by hand it stays.
 */
export function DocumentDetailsForm({
  doc,
  clientName,
  projectLabel,
  cancelHref,
  dueDays,
}: {
  doc: DocumentDetailsValues;
  clientName: string;
  projectLabel: string;
  cancelHref: string;
  dueDays: number;
}) {
  const [state, formAction, pending] = useActionState(
    (prev: Kept<DocumentFormState>, formData: FormData) => keepOnError(updateDocument(doc.id, prev, formData), formData),
    { error: null } as Kept<DocumentFormState>
  );
  const v = state.values;
  const estimate = doc.document_type === "estimate";
  const text = (name: keyof DocumentDetailsValues) => v?.[name] ?? String(doc[name] ?? "");
  const [date, setDate] = useState(text("invoice_date"));
  const [dueDate, setDueDate] = useState(text("due_date"));
  // The last finished date typed, which the due date is measured from.
  const [lastDate, setLastDate] = useState(date);

  function chooseDate(value: string) {
    setDate(value);
    if (!isTypedDate(value)) return;
    setDueDate(followDueDate(lastDate, value, dueDate, dueDays));
    setLastDate(value);
  }

  return (
    <form action={formAction}>
      <dl className="mb-4 grid grid-cols-[6rem_1fr] gap-y-1 text-sm">
        <dt className="font-medium text-slate-700">Client</dt>
        <dd className="text-slate-900">{clientName}</dd>
        <dt className="font-medium text-slate-700">Project</dt>
        <dd className="text-slate-900">{projectLabel}</dd>
      </dl>
      <FieldGroup>
        <Label htmlFor="title">Title</Label>
        <Input id="title" name="title" defaultValue={text("title")} placeholder="e.g. Fire Pit Area Installation" />
      </FieldGroup>
      <FieldGroup>
        <Label htmlFor="summary">Summary (a blank line starts a new paragraph)</Label>
        <Textarea id="summary" name="summary" rows={4} defaultValue={text("summary")} />
      </FieldGroup>
      <div className="grid gap-x-4 sm:grid-cols-3">
        <FieldGroup>
          <Label htmlFor="invoice_date">{estimate ? "Estimate date" : "Invoice date"}</Label>
          <Input
            id="invoice_date"
            name="invoice_date"
            type="date"
            required
            value={date}
            onChange={(e) => chooseDate(e.target.value)}
          />
        </FieldGroup>
        <FieldGroup>
          <Label htmlFor="due_date">{estimate ? "Good until" : "Due by"}</Label>
          <Input id="due_date" name="due_date" type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
        </FieldGroup>
        <FieldGroup>
          <Label htmlFor="tax_rate">Tax rate (0.07 = 7%)</Label>
          <Input
            id="tax_rate"
            name="tax_rate"
            type="number"
            step="0.0001"
            min="0"
            max="1"
            required
            defaultValue={text("tax_rate")}
          />
        </FieldGroup>
      </div>

      {estimate && (
        <>
          <div className="grid grid-cols-2 gap-x-4">
            <FieldGroup>
              <Label htmlFor="allowance_amount">Unforeseen conditions allowance ($, optional)</Label>
              <Input id="allowance_amount" name="allowance_amount" inputMode="decimal" defaultValue={text("allowance_amount")} />
            </FieldGroup>
            <FieldGroup>
              <Label htmlFor="deposit_amount">Deposit to begin work ($, optional)</Label>
              <Input id="deposit_amount" name="deposit_amount" inputMode="decimal" defaultValue={text("deposit_amount")} />
            </FieldGroup>
          </div>
          <FieldGroup>
            <Label htmlFor="deposit_description">What the deposit covers</Label>
            <Input
              id="deposit_description"
              name="deposit_description"
              placeholder="e.g. Materials and Equipment Rental"
              defaultValue={text("deposit_description")}
            />
          </FieldGroup>
        </>
      )}

      <FieldGroup>
        <Label htmlFor="payment_method_text">Payment method</Label>
        <Input
          id="payment_method_text"
          name="payment_method_text"
          placeholder="e.g. Zelle to OceanOutdoorServices@gmail.com"
          defaultValue={text("payment_method_text")}
        />
        <p className="mt-1 text-xs text-slate-600">
          {estimate
            ? "Fills {payment_method} in the wording below."
            : 'Shown as "Preferred Payment Method:" on the invoice.'}
        </p>
      </FieldGroup>

      {estimate ? (
        <>
          <h2 className="mb-2 mt-6 text-sm font-semibold text-slate-900">Wording</h2>
          <PlaceholderHelp />
          <FieldGroup>
            <Label htmlFor="allowance_text">Allowance paragraph (shown only with an allowance)</Label>
            <Textarea id="allowance_text" name="allowance_text" rows={6} defaultValue={text("allowance_text")} />
          </FieldGroup>
          <FieldGroup>
            <Label htmlFor="payment_terms_text">Payment terms</Label>
            <Textarea id="payment_terms_text" name="payment_terms_text" rows={5} defaultValue={text("payment_terms_text")} />
          </FieldGroup>
          <FieldGroup>
            <Label htmlFor="approval_text">Approval and scheduling</Label>
            <Textarea id="approval_text" name="approval_text" rows={4} defaultValue={text("approval_text")} />
          </FieldGroup>
        </>
      ) : (
        <FieldGroup>
          <Label htmlFor="message">Message (shown at the bottom of the invoice; leave blank for none)</Label>
          <Textarea id="message" name="message" rows={2} defaultValue={text("message")} />
        </FieldGroup>
      )}

      <div className="flex items-center gap-2">
        <Button type="submit" disabled={pending}>
          {pending ? "Saving…" : "Save changes"}
        </Button>
        <LinkButton href={cancelHref} variant="ghost">
          Cancel
        </LinkButton>
        <p aria-live="polite" className="text-sm text-red-700">
          {state.error}
        </p>
      </div>
    </form>
  );
}
