"use client";

import { useActionState, useState } from "react";
import { Input, Textarea, Label, FieldGroup } from "@/components/ui/field";
import { Button } from "@/components/ui/button";
import { ConfirmButton } from "@/components/ui/confirm-button";
import { CancelAdd, useCloseAddPanel } from "@/components/ui/add-panel";
import { deleteActivityNote, updateActivityNote, type NoteFormState } from "@/app/clients/actions";

const initialState: NoteFormState = { error: null };

type Props = {
  action: (prev: NoteFormState, formData: FormData) => Promise<NoteFormState>;
  /** "Now" in the business time zone when the page rendered (datetime-local format). */
  defaultContactDate: string;
  /** Latest selectable value: end of today in the business time zone. */
  maxContactDate: string;
};

export function ActivityNoteFormFields({ action, defaultContactDate, maxContactDate }: Props) {
  // Whether the user picked a contact time. If not, the server saves the note with
  // the time it's saved, not the minute the page loaded.
  const [dateChanged, setDateChanged] = useState(false);
  const closePanel = useCloseAddPanel();
  const [state, formAction, pending] = useActionState(
    async (prev: NoteFormState, formData: FormData) => {
      const result = await action(prev, formData);
      if (!result.error) {
        setDateChanged(false);
        closePanel();
      }
      return result;
    },
    initialState
  );
  // React resets the form after every submit. On an error the fields reset to
  // what was submitted, so the note isn't lost; on success, to the page defaults.
  const values = state.error ? state.values : undefined;

  return (
    <form action={formAction} className="space-y-2">
      <FieldGroup>
        <Label htmlFor="content">Note</Label>
        <Textarea id="content" name="content" rows={2} required defaultValue={values?.content} />
      </FieldGroup>
      <div className="grid gap-x-3 sm:grid-cols-2">
        <FieldGroup>
          <Label htmlFor="author">Author</Label>
          <Input id="author" name="author" defaultValue={values?.author} />
        </FieldGroup>
        <FieldGroup>
          <Label htmlFor="contact_date">Contacted on</Label>
          <Input
            id="contact_date"
            name="contact_date"
            type="datetime-local"
            defaultValue={values?.contact_date ?? defaultContactDate}
            max={maxContactDate}
            onChange={() => setDateChanged(true)}
            aria-invalid={state.error ? true : undefined}
            aria-describedby="note-form-error"
          />
          <input type="hidden" name="contact_date_changed" value={dateChanged ? "1" : ""} />
        </FieldGroup>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Button type="submit" disabled={pending}>
          {pending ? "Saving…" : "Save note"}
        </Button>
        <CancelAdd />
        <p id="note-form-error" aria-live="polite" className="text-sm text-red-700">
          {state.error}
        </p>
      </div>
    </form>
  );
}

/**
 * One saved note with Edit (inline form) and Delete (behind a confirmation).
 * `meta` is the author and date line, worked out on the server.
 */
export function EditableNote({
  note,
  meta,
  contactDateValue,
  maxContactDate,
}: {
  note: { id: string; content: string; author: string | null };
  meta: string;
  /** The note's contact date in datetime-local format, business time zone. */
  contactDateValue: string;
  maxContactDate: string;
}) {
  const [editing, setEditing] = useState(false);
  const [state, formAction, pending] = useActionState(
    async (prev: NoteFormState, formData: FormData) => {
      const result = await updateActivityNote(note.id, prev, formData);
      if (!result.error) setEditing(false);
      return result;
    },
    initialState
  );
  const values = state.error ? state.values : undefined;
  const prefix = `note_${note.id}`;

  if (!editing) {
    return (
      <li className="py-2.5">
        <div>{note.content}</div>
        <div className="flex items-center justify-between gap-2 text-xs text-slate-600">
          <span className="min-w-0">{meta}</span>
          <div className="flex shrink-0 gap-1">
            <Button type="button" variant="ghost" size="sm" onClick={() => setEditing(true)}>
              Edit
            </Button>
            <ConfirmButton
              action={deleteActivityNote.bind(null, note.id)}
              label="Delete"
              question="Delete this note?"
              confirmLabel="Delete note"
              size="sm"
            />
          </div>
        </div>
      </li>
    );
  }

  return (
    <li className="py-2.5">
      <form action={formAction} className="space-y-2 rounded-lg bg-slate-100 p-3">
        <FieldGroup>
          <Label htmlFor={`${prefix}_content`}>Note</Label>
          <Textarea
            id={`${prefix}_content`}
            name="content"
            rows={2}
            required
            defaultValue={values?.content ?? note.content}
          />
        </FieldGroup>
        <div className="grid gap-x-3 sm:grid-cols-2">
          <FieldGroup>
            <Label htmlFor={`${prefix}_author`}>Author</Label>
            <Input id={`${prefix}_author`} name="author" defaultValue={values?.author ?? note.author ?? ""} />
          </FieldGroup>
          <FieldGroup>
            <Label htmlFor={`${prefix}_date`}>Contacted on</Label>
            <Input
              id={`${prefix}_date`}
              name="contact_date"
              type="datetime-local"
              required
              defaultValue={values?.contact_date ?? contactDateValue}
              max={maxContactDate}
            />
          </FieldGroup>
        </div>
        <div className="flex items-center gap-2">
          <Button type="submit" disabled={pending}>
            {pending ? "Saving…" : "Save"}
          </Button>
          <Button type="button" variant="ghost" onClick={() => setEditing(false)}>
            Cancel
          </Button>
          <p aria-live="polite" className="text-sm text-red-700">
            {state.error}
          </p>
        </div>
      </form>
    </li>
  );
}
