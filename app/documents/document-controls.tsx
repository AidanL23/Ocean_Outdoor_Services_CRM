"use client";

import { useActionState, useState } from "react";
import { finaliseInvoice } from "@/app/invoices/actions";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/field";
import { ErrorText } from "@/components/ui/error-text";
import { CancelAdd, useCloseAddPanel } from "@/components/ui/add-panel";
import { keepOnError, type Kept } from "@/lib/form-state";
import { ESTIMATE_STATUSES } from "@/lib/invoices/status";
import { addPayment, changeEstimateStatus, saveSentCopy, type DocumentFormState } from "./actions";

type KeptState = Kept<DocumentFormState>;
const initial: KeptState = { error: null };

/** Buttons to move an estimate to any other status. */
export function EstimateStatusControls({ estimateId, status }: { estimateId: string; status: string }) {
  const [state, formAction, pending] = useActionState(
    (prev: DocumentFormState, formData: FormData) => changeEstimateStatus(estimateId, prev, formData),
    initial
  );
  return (
    <div className="flex flex-col items-end gap-1">
      <form action={formAction} className="flex flex-wrap items-center justify-end gap-1">
        <span className="mr-1 text-xs text-slate-600">Mark as</span>
        {ESTIMATE_STATUSES.filter((s) => s.value !== status).map((s) => (
          <Button
            key={s.value}
            type="submit"
            name="status"
            value={s.value}
            variant="ghost"
            size="sm"
            disabled={pending}
          >
            {s.label}
          </Button>
        ))}
      </form>
      <ErrorText error={state.error} />
    </div>
  );
}

/** Gives a draft maintenance invoice its number. Asks first: afterwards it can only be voided. */
export function FinaliseInvoiceButton({ invoiceId }: { invoiceId: string }) {
  const [asking, setAsking] = useState(false);
  const [state, formAction, pending] = useActionState(() => finaliseInvoice(invoiceId), initial);

  return (
    <form action={formAction} className="flex flex-col items-end gap-1">
      {asking ? (
        <div className="flex flex-wrap items-center justify-end gap-2">
          <p className="text-sm text-slate-700">Give it the next M number, dated today (a due date set by hand is kept)? It can&apos;t be deleted afterwards.</p>
          <Button type="submit" disabled={pending}>
            {pending ? "Finalising…" : "Finalise invoice"}
          </Button>
          <Button type="button" variant="ghost" onClick={() => setAsking(false)}>
            Cancel
          </Button>
        </div>
      ) : (
        <Button type="button" onClick={() => setAsking(true)}>
          Finalise
        </Button>
      )}
      <ErrorText error={state.error} />
    </form>
  );
}

/** Saves the PDF as it is now as the copy that was sent. */
export function SaveSentCopyButton({ documentId, isDraftEstimate }: { documentId: string; isDraftEstimate: boolean }) {
  const [state, formAction, pending] = useActionState(
    () => saveSentCopy(documentId),
    initial
  );
  return (
    <form action={formAction} className="flex flex-col items-end gap-1">
      <Button
        type="submit"
        variant="secondary"
        disabled={pending}
        title={isDraftEstimate ? "Stores the PDF and marks the estimate sent" : "Stores the PDF as sent"}
      >
        {pending ? "Saving PDF…" : "Save sent copy"}
      </Button>
      {state.saved && !pending && <p className="text-xs text-green-800">Saved.</p>}
      <ErrorText error={state.error} />
    </form>
  );
}

export function AddPaymentForm({
  documentId,
  today,
  isEstimate,
}: {
  documentId: string;
  /** Today in the business time zone (YYYY-MM-DD), the default date. */
  today: string;
  isEstimate: boolean;
}) {
  const closePanel = useCloseAddPanel();
  const [state, formAction, pending] = useActionState(
    async (prev: KeptState, formData: FormData) => {
      const result = await keepOnError(addPayment(documentId, prev, formData), formData);
      if (!result.error) closePanel();
      return result;
    },
    initial
  );
  const v = state.values;
  return (
    <form action={formAction} className="flex flex-col gap-2">
      <div>
        <Label htmlFor="payment_date">Date</Label>
        <Input id="payment_date" name="payment_date" type="date" required defaultValue={v?.payment_date ?? today} />
      </div>
      <div>
        <Label htmlFor="payment_amount">Amount</Label>
        <Input id="payment_amount" name="amount" inputMode="decimal" required defaultValue={v?.amount} />
      </div>
      <div>
        <Label htmlFor="payment_method">Method</Label>
        <Input id="payment_method" name="method" placeholder="Zelle, check, …" defaultValue={v?.method} />
      </div>
      <div>
        <Label htmlFor="payment_note">Note</Label>
        <Input id="payment_note" name="note" defaultValue={v?.note} />
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Button type="submit" disabled={pending}>
          {pending ? "Adding…" : isEstimate ? "Record deposit" : "Record payment"}
        </Button>
        <CancelAdd />
        <ErrorText error={state.error} />
      </div>
    </form>
  );
}
