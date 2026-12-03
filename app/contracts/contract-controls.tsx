"use client";

import { useActionState } from "react";
import { Button, LinkButton } from "@/components/ui/button";
import { FieldGroup, Label, Textarea } from "@/components/ui/field";
import { SubmitButton } from "@/components/ui/submit-button";
import { PlaceholderHelp } from "@/components/placeholder-help";
import { keepOnError, type Kept } from "@/lib/form-state";
import { CONTRACT_STATUSES } from "@/lib/contracts/status";
import { CONTRACT_PLACEHOLDERS, CONTRACT_WORDING_FIELDS, type ContractWording } from "@/lib/contracts/wording";
import { changeContractStatus, saveContractCopy, updateContract, type ContractFormState } from "./actions";

const initial: Kept<ContractFormState> = { error: null };

function ErrorText({ error }: { error: string | null }) {
  return error ? (
    <p aria-live="polite" className="text-sm text-red-700">
      {error}
    </p>
  ) : null;
}

/** Saves the PDF as it is now as the copy that was sent; a draft contract becomes sent. */
export function SaveContractCopyButton({ contractId, isDraft }: { contractId: string; isDraft: boolean }) {
  const [state, formAction, pending] = useActionState(() => saveContractCopy(contractId), initial);
  return (
    <form action={formAction} className="flex flex-col items-end gap-1">
      <Button
        type="submit"
        variant="secondary"
        disabled={pending}
        title={isDraft ? "Stores the PDF and marks the contract sent" : "Stores the PDF as sent"}
      >
        {pending ? "Saving PDF…" : "Save sent copy"}
      </Button>
      {state.saved && !pending && <p className="text-xs text-emerald-700">Saved.</p>}
      <ErrorText error={state.error} />
    </form>
  );
}

/** Buttons to move a contract to any other status. Accepting it activates a draft agreement. */
export function ContractStatusControls({ contractId, status }: { contractId: string; status: string }) {
  const [state, formAction, pending] = useActionState(
    (prev: ContractFormState, formData: FormData) => changeContractStatus(contractId, prev, formData),
    initial
  );
  return (
    <div className="flex flex-col items-end gap-1">
      <form action={formAction} className="flex flex-wrap items-center justify-end gap-1">
        <span className="mr-1 text-xs text-gray-500">Mark as</span>
        {CONTRACT_STATUSES.filter((s) => s.value !== status).map((s) => (
          <Button
            key={s.value}
            type="submit"
            name="status"
            value={s.value}
            variant="ghost"
            className="px-2 py-1 text-xs"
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

const ROWS: Partial<Record<keyof ContractWording, number>> = {
  overview_text: 6,
  additional_services_text: 6,
  pet_waste_text: 6,
  contact_text: 4,
};

/** A contract's own wording. Save opens the contract. */
export function ContractWordingEditForm({
  contractId,
  wording,
  cancelHref,
}: {
  contractId: string;
  wording: ContractWording;
  cancelHref: string;
}) {
  const [state, formAction] = useActionState(
    (prev: Kept<ContractFormState>, formData: FormData) =>
      keepOnError(updateContract(contractId, prev, formData), formData),
    initial
  );
  const v = state.values;
  return (
    <form action={formAction}>
      <PlaceholderHelp placeholders={CONTRACT_PLACEHOLDERS} />
      <p className="mb-4 text-xs text-gray-500">
        A line starting with &quot;- &quot; prints as a bullet. The prices, visits, schedule and calendar come from the
        agreement: edit the agreement to change them.
      </p>
      {CONTRACT_WORDING_FIELDS.map(({ name, label }) => (
        <FieldGroup key={name}>
          <Label htmlFor={name}>{label}</Label>
          <Textarea id={name} name={name} rows={ROWS[name] ?? 3} defaultValue={v?.[name] ?? wording[name]} />
        </FieldGroup>
      ))}
      <div className="flex items-center gap-3">
        <SubmitButton pendingLabel="Saving…">Save</SubmitButton>
        <LinkButton href={cancelHref} variant="ghost">
          Cancel
        </LinkButton>
        <ErrorText error={state.error} />
      </div>
    </form>
  );
}
