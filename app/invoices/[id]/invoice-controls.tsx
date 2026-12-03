"use client";

import { useActionState, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input, Label, Select } from "@/components/ui/field";
import {
  addLineItem,
  changeInvoiceStatus,
  deleteLineItem,
  updateLineItem,
  type InvoiceFormState,
} from "@/app/invoices/actions";
import { ConfirmButton } from "@/components/ui/confirm-button";
import { Td, Tr } from "@/components/ui/table";
import { keepOnError, type Kept } from "@/lib/form-state";

type KeptState = Kept<InvoiceFormState>;

const initial: KeptState = { error: null };
const small = "px-2 py-1 text-xs";

function ErrorText({ error }: { error: string | null }) {
  return error ? (
    <p aria-live="polite" className="text-sm text-red-700">
      {error}
    </p>
  ) : null;
}

type Reasoned = "void" | "uncollectible";
const REASONED: Record<Reasoned, { label: string; question: string; confirm: string }> = {
  void: {
    label: "Void",
    question: "Void this invoice? This is final: it can't be edited or changed back.",
    confirm: "Void invoice",
  },
  uncollectible: {
    label: "Mark Uncollectible",
    question: "Mark this invoice uncollectible? You can still mark it paid later.",
    confirm: "Mark uncollectible",
  },
};

/**
 * The invoice's status buttons: Mark Paid / Unpaid, and Void and Mark Uncollectible,
 * which ask for a reason and a date. Nothing shows on a void or draft invoice.
 */
export function InvoiceStatusControls({
  invoiceId,
  status,
  today,
}: {
  invoiceId: string;
  status: string;
  /** Today in the business time zone (YYYY-MM-DD), the default date. */
  today: string;
}) {
  const [asking, setAsking] = useState<Reasoned | null>(null);
  const [state, formAction, pending] = useActionState(
    async (prev: KeptState, formData: FormData) => {
      const result = await keepOnError(changeInvoiceStatus(invoiceId, prev, formData), formData);
      if (result.saved) setAsking(null);
      return result;
    },
    initial
  );

  if (status === "void" || status === "draft") return null;

  if (asking) {
    const text = REASONED[asking];
    return (
      <form
        action={formAction}
        role="alertdialog"
        aria-label={text.question}
        className="w-full max-w-md space-y-2 rounded-md border border-red-200 bg-red-50 p-3"
      >
        <p className="text-sm text-red-900">{text.question}</p>
        <input type="hidden" name="status" value={asking} />
        <div className="grid gap-2 sm:grid-cols-[1fr_9rem]">
          <div>
            <Label htmlFor="status_reason">Reason</Label>
            <Input id="status_reason" name="status_reason" required defaultValue={state.values?.status_reason} />
          </div>
          <div>
            <Label htmlFor="status_date">Date</Label>
            <Input id="status_date" name="status_date" type="date" required defaultValue={state.values?.status_date ?? today} />
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Button type="submit" variant="danger" disabled={pending}>
            {pending ? "Saving…" : text.confirm}
          </Button>
          <Button type="button" variant="ghost" onClick={() => setAsking(null)}>
            Cancel
          </Button>
        </div>
        <ErrorText error={state.error} />
      </form>
    );
  }

  const quick = status === "paid" ? "unpaid" : "paid";
  return (
    <div className="flex flex-col items-end gap-1">
      <div className="flex flex-wrap gap-2">
        <form action={formAction}>
          <input type="hidden" name="status" value={quick} />
          <Button type="submit" variant={quick === "paid" ? "primary" : "secondary"} disabled={pending}>
            Mark as {quick === "paid" ? "Paid" : "Unpaid"}
          </Button>
        </form>
        {status === "unpaid" && (
          <Button type="button" variant="secondary" onClick={() => setAsking("uncollectible")}>
            {REASONED.uncollectible.label}
          </Button>
        )}
        {status !== "paid" && (
          <Button type="button" variant="secondary" onClick={() => setAsking("void")}>
            {REASONED.void.label}
          </Button>
        )}
      </div>
      <ErrorText error={state.error} />
    </div>
  );
}

export type LineItemValues = {
  line_date: string | null;
  description: string;
  action: string | null;
  qty: number;
  unit_price: number;
  discount_pct: number;
};

const ACTIONS = ["Hours", "Material", "Other"];

/** The line item fields, shared by the add form and inline edit. */
function LineItemFields({
  prefix,
  item,
  values,
  defaultAction = "Hours",
}: {
  prefix: string;
  item?: LineItemValues;
  /** What was submitted, after an error. */
  values?: Record<string, string>;
  /** A new line's action; "" for none (estimates, whose lines are lump sums). */
  defaultAction?: string;
}) {
  const action = values?.action ?? (item ? item.action ?? "" : defaultAction);
  return (
    <>
      <div>
        <Label htmlFor={`${prefix}_line_date`}>Date</Label>
        <Input id={`${prefix}_line_date`} name="line_date" type="date" defaultValue={values?.line_date ?? item?.line_date ?? ""} />
      </div>
      <div>
        <Label htmlFor={`${prefix}_description`}>Description</Label>
        <Input id={`${prefix}_description`} name="description" required defaultValue={values?.description ?? item?.description} />
      </div>
      <div>
        <Label htmlFor={`${prefix}_action`}>Action</Label>
        <Select id={`${prefix}_action`} name="action" defaultValue={action}>
          {/* Keep an older value that isn't in the list. */}
          <option value="">—</option>
          {[...new Set([...ACTIONS, action])].filter(Boolean).map((a) => (
            <option key={a} value={a}>
              {a}
            </option>
          ))}
        </Select>
      </div>
      <div>
        <Label htmlFor={`${prefix}_qty`}>Qty</Label>
        <Input id={`${prefix}_qty`} name="qty" type="number" step="0.01" min="0" defaultValue={values?.qty ?? item?.qty ?? 1} />
      </div>
      <div>
        <Label htmlFor={`${prefix}_unit_price`}>Unit Price</Label>
        <Input
          id={`${prefix}_unit_price`}
          name="unit_price"
          type="number"
          step="0.01"
          min="0"
          defaultValue={values?.unit_price ?? item?.unit_price ?? 0}
        />
      </div>
      <div>
        <Label htmlFor={`${prefix}_discount_pct`}>Discount %</Label>
        <Input
          id={`${prefix}_discount_pct`}
          name="discount_pct"
          type="number"
          step="0.01"
          min="0"
          max="100"
          defaultValue={values?.discount_pct ?? item?.discount_pct ?? 0}
        />
      </div>
    </>
  );
}

export function AddLineItemForm({ invoiceId, defaultAction }: { invoiceId: string; defaultAction?: string }) {
  const [state, formAction, pending] = useActionState(
    (prev: KeptState, formData: FormData) => keepOnError(addLineItem(invoiceId, prev, formData), formData),
    initial
  );
  return (
    <form action={formAction} className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3">
      <LineItemFields prefix="new" values={state.values} defaultAction={defaultAction} />
      <div className="col-span-full flex items-center gap-3">
        <Button type="submit" variant="secondary" disabled={pending}>
          {pending ? "Adding…" : "Add Line Item"}
        </Button>
        <ErrorText error={state.error} />
      </div>
    </form>
  );
}

/**
 * One line item row. Edit swaps the row for a full-width form; Remove asks first.
 * `cells` are the row's formatted values, worked out on the server. On a void
 * invoice (`locked`) there are no buttons.
 */
export function LineItemRow({
  invoiceId,
  itemId,
  item,
  cells,
  locked,
  removable = true,
}: {
  invoiceId: string;
  itemId: string;
  item: LineItemValues;
  cells: string[];
  locked: boolean;
  removable?: boolean;
}) {
  const [editing, setEditing] = useState(false);
  const [state, formAction, pending] = useActionState(
    async (prev: KeptState, formData: FormData) => {
      const result = await keepOnError(updateLineItem(invoiceId, itemId, prev, formData), formData);
      if (result.saved) setEditing(false);
      return result;
    },
    initial
  );

  if (editing) {
    return (
      <Tr>
        <Td colSpan={cells.length + 1}>
          <form
            action={formAction}
            className="grid grid-cols-2 gap-2 rounded-md border border-gray-200 bg-gray-50 p-3 sm:grid-cols-3"
          >
            <LineItemFields prefix={`line_${itemId}`} item={item} values={state.values} />
            <div className="col-span-full flex items-center gap-2">
              <Button type="submit" variant="secondary" disabled={pending}>
                {pending ? "Saving…" : "Save"}
              </Button>
              <Button type="button" variant="ghost" onClick={() => setEditing(false)}>
                Cancel
              </Button>
              <ErrorText error={state.error} />
            </div>
          </form>
        </Td>
      </Tr>
    );
  }

  return (
    <Tr>
      {cells.map((cell, i) => (
        <Td key={i}>{cell}</Td>
      ))}
      <Td>
        {!locked && (
          <div className="flex justify-end gap-1">
            <Button type="button" variant="ghost" className={small} onClick={() => setEditing(true)}>
              Edit
            </Button>
            {removable && (
              <ConfirmButton
                action={deleteLineItem.bind(null, invoiceId, itemId)}
                label="Remove"
                question={`Remove "${item.description}"?`}
                confirmLabel="Remove line"
                className={small}
              />
            )}
          </div>
        )}
      </Td>
    </Tr>
  );
}
