"use client";

import { useActionState, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/field";
import { draftMaintenanceInvoices, type DraftMonthState } from "./actions";

/** Drafts the month's maintenance invoices. Running it again only adds what isn't billed yet. */
export function DraftMaintenanceForm({ defaultMonth, maxMonth }: { defaultMonth: string; maxMonth: string }) {
  // Controlled, so the chosen month stays after the form is submitted.
  const [month, setMonth] = useState(defaultMonth);
  const [state, formAction, pending] = useActionState(draftMaintenanceInvoices, { error: null } as DraftMonthState);

  return (
    <form action={formAction} className="flex flex-wrap items-end gap-3">
      <div>
        <Label htmlFor="month">Month</Label>
        <Input
          id="month"
          name="month"
          type="month"
          required
          max={maxMonth}
          value={month}
          onChange={(e) => setMonth(e.target.value)}
        />
      </div>
      <Button type="submit" variant="secondary" disabled={pending}>
        {pending ? "Drafting…" : "Draft maintenance invoices"}
      </Button>
      <p aria-live="polite" className={state.error ? "text-sm text-red-700" : "text-sm text-slate-600"}>
        {!pending && (state.error ?? state.message)}
      </p>
    </form>
  );
}
