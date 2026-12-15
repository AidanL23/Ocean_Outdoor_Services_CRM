"use client";

// The visit list on an active or ended agreement's page: mark visits done or skipped,
// move them, add notes, one-off visits and extras. None of it changes the price.

import { useActionState, useState } from "react";
import { Button } from "@/components/ui/button";
import { ConfirmButton } from "@/components/ui/confirm-button";
import { VisitStatusBadge, badgeClasses } from "@/components/ui/status-badge";
import { TONE } from "@/lib/badge-tones";
import { cn } from "@/lib/utils";
import { Input, Label, Select, Textarea } from "@/components/ui/field";
import { formatMoney } from "@/lib/agreements/format";
import { moneyInputValue } from "@/lib/agreements/input";
import { formatDate } from "@/lib/agreements/schedule";
import type { Term } from "@/lib/agreements/visits";
import type { BilledOn } from "@/lib/agreements/load";
import { BilledTag } from "./billed-tag";
import { ErrorText } from "@/components/ui/error-text";
import { keepOnError, type Kept } from "@/lib/form-state";
import {
  addExtra,
  addVisit,
  removeExtra,
  removeVisit,
  setVisitStatus,
  updateVisit,
  type VisitFormState,
} from "../actions";

export type VisitRow = {
  id: string;
  date: string;
  status: string;
  notes: string | null;
  price: number;
  /** Not on the schedule: a one-off visit, or one moved off its scheduled date. */
  added: boolean;
  billed?: BilledOn;
};
export type ExtraRow = {
  id: string;
  date: string;
  description: string;
  price: number;
  notes: string | null;
  billed?: BilledOn;
};

/** On a finalised invoice: it can't be removed until that invoice is voided. */
const isFinal = (billed: BilledOn | undefined) => billed !== undefined && billed.number !== null;
export type ExtraOption = { id: string; name: string; default_price: number | null };

const initial: Kept<VisitFormState> = { error: null, saved: false };
/** One extra under a visit or in a month's list, with Remove behind a confirmation. */
export function ExtraLine({ extra, showDate }: { extra: ExtraRow; showDate?: boolean }) {
  return (
    <li className="flex flex-wrap items-center gap-x-3 gap-y-1 py-1 text-sm">
      <span className="text-slate-500">+</span>
      {showDate && (
        <span className="w-24 tabular-nums text-slate-600">
          {formatDate(extra.date, { weekday: "short", month: "short", day: "numeric" })}
        </span>
      )}
      <span className="text-slate-900">{extra.description}</span>
      <span className="tabular-nums text-slate-900">{formatMoney(extra.price)}</span>
      {extra.notes && <span className="text-slate-600">{extra.notes}</span>}
      {extra.billed && <BilledTag billed={extra.billed} />}
      {!isFinal(extra.billed) && (
        <span className="ml-auto">
          <ConfirmButton
            action={removeExtra.bind(null, extra.id)}
            label="Remove"
            question={`Remove ${extra.description} (${formatMoney(extra.price)})?`}
            confirmLabel="Remove extra"
            size="sm"
          />
        </span>
      )}
    </li>
  );
}

/**
 * Adding an extra, at a visit (visitId; it takes the visit's date) or straight to the
 * agreement (with its own date). Choosing from the list fills in its default price.
 */
export function ExtraForm({
  agreementId,
  visitId,
  term,
  options,
  onClose,
}: {
  agreementId: string;
  visitId: string | null;
  term: Term;
  options: ExtraOption[];
  onClose: () => void;
}) {
  const [choice, setChoice] = useState(options[0]?.id ?? "other");
  const chosen = options.find((o) => o.id === choice);
  const [price, setPrice] = useState(
    chosen?.default_price != null ? moneyInputValue(chosen.default_price) : ""
  );
  // On an error React resets the form: keep what was typed (values) in the uncontrolled fields.
  const [state, formAction, pending] = useActionState(async (prev: Kept<VisitFormState>, formData: FormData) => {
    const result = await keepOnError(addExtra(agreementId, visitId, prev, formData), formData);
    if (result.saved) onClose();
    return result;
  }, initial);

  function choose(id: string) {
    setChoice(id);
    const option = options.find((o) => o.id === id);
    if (option?.default_price != null) setPrice(moneyInputValue(option.default_price));
  }

  const prefix = visitId ?? "agreement";
  return (
    <form action={formAction} className="mt-2 rounded-lg bg-slate-100 p-3">
      <div className="grid gap-2 sm:grid-cols-[1fr_6rem_9rem]">
        <div>
          <Label htmlFor={`extra_${prefix}_choice`}>Extra</Label>
          <Select id={`extra_${prefix}_choice`} value={choice} onChange={(e) => choose(e.target.value)}>
            {options.map((o) => (
              <option key={o.id} value={o.id}>
                {o.name}
              </option>
            ))}
            <option value="other">Other (type it)</option>
          </Select>
          {chosen ? (
            <input type="hidden" name="description" value={chosen.name} />
          ) : (
            <Input
              name="description"
              className="mt-2"
              placeholder="What was done"
              aria-label="Description"
              required
              defaultValue={state.values?.description}
            />
          )}
        </div>
        <div>
          <Label htmlFor={`extra_${prefix}_price`}>Price ($)</Label>
          <Input
            id={`extra_${prefix}_price`}
            name="price"
            inputMode="decimal"
            value={price}
            onChange={(e) => setPrice(e.target.value)}
            required
          />
        </div>
        {visitId === null && (
          <div>
            <Label htmlFor={`extra_${prefix}_date`}>Date</Label>
            <Input
              id={`extra_${prefix}_date`}
              name="extra_date"
              type="date"
              min={term.startDate}
              max={term.endDate}
              required
              defaultValue={state.values?.extra_date}
            />
          </div>
        )}
      </div>
      <div className="mt-2">
        <Label htmlFor={`extra_${prefix}_notes`}>Notes</Label>
        <Input id={`extra_${prefix}_notes`} name="notes" defaultValue={state.values?.notes} />
      </div>
      <div className="mt-2 flex gap-2">
        <Button type="submit" size="sm" disabled={pending}>
          {pending ? "Adding…" : "Add extra"}
        </Button>
        <Button type="button" variant="ghost" size="sm" onClick={onClose}>
          Cancel
        </Button>
      </div>
      <ErrorText error={state.error} className="mt-1" />
    </form>
  );
}

/** A visit: status buttons, Edit (date and notes), Add extra, Remove (planned only), and its extras. */
export function VisitItem({
  agreementId,
  visit,
  extras,
  term,
  today,
  options,
  showPrice,
}: {
  agreementId: string;
  visit: VisitRow;
  extras: ExtraRow[];
  term: Term;
  today: string;
  options: ExtraOption[];
  showPrice: boolean;
}) {
  const [mode, setMode] = useState<"view" | "edit" | "extra">("view");
  const [statusState, statusAction, statusPending] = useActionState(
    setVisitStatus.bind(null, visit.id),
    initial
  );
  const [editState, editAction, editPending] = useActionState(async (prev: Kept<VisitFormState>, formData: FormData) => {
    const result = await keepOnError(updateVisit(visit.id, prev, formData), formData);
    if (result.saved) setMode("view");
    return result;
  }, initial);
  const planned = visit.status === "planned";
  // Done only from the visit's day: one done early has its date edited first.
  const due = planned && visit.date <= today;

  return (
    <li className="border-b border-slate-200 py-2 last:border-b-0">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <span className="w-24 text-sm font-semibold tabular-nums text-slate-900">
          {formatDate(visit.date, { weekday: "short", month: "short", day: "numeric" })}
        </span>
        {/* Its day has passed and it wasn't marked done or skipped (as on the dashboard). */}
        {planned && visit.date < today ? (
          <span className={cn(badgeClasses, TONE.amber)}>Not marked</span>
        ) : (
          <VisitStatusBadge status={visit.status} />
        )}
        {visit.added && (
          <span className="text-xs text-blue-700" title="Not on the schedule: a one-off visit, or one moved off its scheduled date.">
            added
          </span>
        )}
        {showPrice && <span className="text-sm tabular-nums text-slate-600">{formatMoney(visit.price)}</span>}
        {visit.notes && <span className="text-sm text-slate-600 whitespace-pre-line">{visit.notes}</span>}
        {visit.billed && <BilledTag billed={visit.billed} />}
        {/* On a phone the buttons take their own row, Done and Skip first. Done and Skip stand
            out only on a visit that is due; a later one has a quiet Skip. */}
        <div className="flex w-full flex-wrap items-center gap-1.5 md:ml-auto md:w-auto">
          <form action={statusAction} className="flex gap-1.5">
            {planned ? (
              <>
                {due && (
                  <Button type="submit" name="status" value="done" size="sm" disabled={statusPending}>
                    Done
                  </Button>
                )}
                <Button
                  type="submit"
                  name="status"
                  value="skipped"
                  variant={due ? "secondary" : "ghost"}
                  size="sm"
                  disabled={statusPending}
                >
                  Skip
                </Button>
              </>
            ) : (
              <Button type="submit" name="status" value="planned" variant="ghost" size="sm" disabled={statusPending}>
                Undo {visit.status === "done" ? "done" : "skip"}
              </Button>
            )}
          </form>
          <Button type="button" variant="ghost" size="sm" onClick={() => setMode(mode === "edit" ? "view" : "edit")}>
            Edit
          </Button>
          <Button type="button" variant="ghost" size="sm" onClick={() => setMode(mode === "extra" ? "view" : "extra")}>
            Add extra
          </Button>
          {planned && !isFinal(visit.billed) && (
            <ConfirmButton
              action={removeVisit.bind(null, visit.id)}
              label="Remove"
              question={`Remove the visit on ${formatDate(visit.date)}?${extras.length > 0 ? " Its extras stay on the agreement." : ""}`}
              confirmLabel="Remove visit"
              size="sm"
            />
          )}
        </div>
      </div>
      <ErrorText error={statusState.error} className="mt-1" />

      {mode === "edit" && (
        <form action={editAction} className="mt-2 rounded-lg bg-slate-100 p-3">
          <div className="grid gap-2 sm:grid-cols-[10rem_1fr]">
            <div>
              <Label htmlFor={`visit_${visit.id}_date`}>Date</Label>
              <Input
                id={`visit_${visit.id}_date`}
                name="visit_date"
                type="date"
                defaultValue={editState.values?.visit_date ?? visit.date}
                min={term.startDate}
                max={term.endDate}
                required
              />
            </div>
            <div>
              <Label htmlFor={`visit_${visit.id}_notes`}>Notes</Label>
              <Textarea id={`visit_${visit.id}_notes`} name="notes" rows={1} defaultValue={editState.values?.notes ?? visit.notes ?? ""} />
            </div>
          </div>
          <div className="mt-2 flex gap-2">
            <Button type="submit" size="sm" disabled={editPending}>
              {editPending ? "Saving…" : "Save visit"}
            </Button>
            <Button type="button" variant="ghost" size="sm" onClick={() => setMode("view")}>
              Cancel
            </Button>
          </div>
          <ErrorText error={editState.error} className="mt-1" />
        </form>
      )}

      {mode === "extra" && (
        <ExtraForm
          agreementId={agreementId}
          visitId={visit.id}
          term={term}
          options={options}
          onClose={() => setMode("view")}
        />
      )}

      {extras.length > 0 && (
        <ul className="ml-6 mt-1">
          {extras.map((e) => (
            <ExtraLine key={e.id} extra={e} />
          ))}
        </ul>
      )}
    </li>
  );
}

/** "Add a visit" and "Add an extra" (not at a visit), under the visit list. */
export function AddVisitOrExtra({
  agreementId,
  term,
  options,
  flatMonthly,
}: {
  agreementId: string;
  term: Term;
  options: ExtraOption[];
  flatMonthly: boolean;
}) {
  const [mode, setMode] = useState<"none" | "visit" | "extra">("none");
  const [state, formAction, pending] = useActionState(async (prev: Kept<VisitFormState>, formData: FormData) => {
    const result = await keepOnError(addVisit(agreementId, prev, formData), formData);
    if (result.saved) setMode("none");
    return result;
  }, initial);

  return (
    <div className="mt-4">
      <div className="flex flex-wrap gap-2">
        <Button type="button" variant="secondary" onClick={() => setMode(mode === "visit" ? "none" : "visit")}>
          Add a visit
        </Button>
        <Button type="button" variant="secondary" onClick={() => setMode(mode === "extra" ? "none" : "extra")}>
          Add an extra
        </Button>
      </div>

      {mode === "visit" && (
        <form action={formAction} className="mt-2 rounded-lg bg-slate-100 p-3">
          <p className="mb-2 text-sm text-slate-600">
            A one-off visit, e.g. when an on-call client asks.
            {flatMonthly && " It doesn't change the monthly price."}
          </p>
          <div className="grid gap-2 sm:grid-cols-[10rem_1fr]">
            <div>
              <Label htmlFor="new_visit_date">Date</Label>
              <Input
                id="new_visit_date"
                name="visit_date"
                type="date"
                min={term.startDate}
                max={term.endDate}
                required
                defaultValue={state.values?.visit_date}
              />
            </div>
            <div>
              <Label htmlFor="new_visit_notes">Notes</Label>
              <Textarea id="new_visit_notes" name="notes" rows={1} defaultValue={state.values?.notes} />
            </div>
          </div>
          <div className="mt-2 flex gap-2">
            <Button type="submit" size="sm" disabled={pending}>
              {pending ? "Adding…" : "Add visit"}
            </Button>
            <Button type="button" variant="ghost" size="sm" onClick={() => setMode("none")}>
              Cancel
            </Button>
          </div>
          <ErrorText error={state.error} className="mt-1" />
        </form>
      )}

      {mode === "extra" && (
        <ExtraForm
          agreementId={agreementId}
          visitId={null}
          term={term}
          options={options}
          onClose={() => setMode("none")}
        />
      )}
    </div>
  );
}
