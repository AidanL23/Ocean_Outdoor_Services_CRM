"use client";

import { useActionState, useState } from "react";
import { Input, Textarea, Label, FieldGroup } from "@/components/ui/field";
import { Button } from "@/components/ui/button";
import { SubmitButton } from "@/components/ui/submit-button";
import { ConfirmButton } from "@/components/ui/confirm-button";
import { CompanyLogo } from "@/components/company-logo";
import { accentError, accentShades, DEFAULT_ACCENT, normaliseAccent } from "@/lib/company/accent";
import { keepOnError, type Kept } from "@/lib/form-state";
import type { CompanySettings } from "@/lib/settings";
import { PlaceholderHelp } from "@/components/placeholder-help";
import {
  CONTRACT_PLACEHOLDERS,
  CONTRACT_WORDING_FIELDS,
  settingsColumn,
  type ContractWording,
} from "@/lib/contracts/wording";
import {
  removeLogo,
  saveAccentColour,
  saveCompanyProfile,
  saveContractWording,
  saveDocumentSettings,
  saveWordingSettings,
  uploadLogo,
  type SettingsFormState,
} from "./actions";

type Action = (prev: SettingsFormState, formData: FormData) => Promise<SettingsFormState>;

const initialState: Kept<SettingsFormState> = { error: null, saved: false };

/** A settings form's state. After a rejected save the fields show what was typed. */
function useSettingsForm(action: Action) {
  return useActionState(
    (prev: Kept<SettingsFormState>, formData: FormData) => keepOnError(action(prev, formData), formData),
    initialState
  );
}

function SaveRow({
  state,
  label = "Save",
  disabled = false,
}: {
  state: SettingsFormState;
  label?: string;
  disabled?: boolean;
}) {
  return (
    <div className="flex items-center gap-3">
      <SubmitButton pendingLabel="Saving…" {...(disabled && { disabled })}>
        {label}
      </SubmitButton>
      <p aria-live="polite" className="text-sm">
        {state.error ? (
          <span className="text-red-700">{state.error}</span>
        ) : state.saved ? (
          <span className="text-green-800">Saved.</span>
        ) : null}
      </p>
    </div>
  );
}

function TextField({
  name,
  label,
  value,
  typed,
  ...props
}: {
  name: string;
  label: string;
  value: string | number;
  typed: Record<string, string> | undefined;
} & Omit<React.ComponentProps<"input">, "value" | "defaultValue">) {
  return (
    <FieldGroup>
      <Label htmlFor={name}>{label}</Label>
      <Input id={name} name={name} defaultValue={typed?.[name] ?? value} {...props} />
    </FieldGroup>
  );
}

export function CompanyProfileForm({ settings }: { settings: CompanySettings }) {
  const [state, formAction] = useSettingsForm(saveCompanyProfile);
  const v = state.values;
  return (
    <form action={formAction} className="max-w-lg">
      <TextField name="company_name" label="Company name" value={settings.company_name} typed={v} required />
      <FieldGroup>
        <Label htmlFor="company_address">Address (one line per row)</Label>
        <Textarea
          id="company_address"
          name="company_address"
          rows={3}
          defaultValue={v?.company_address ?? settings.company_address}
        />
      </FieldGroup>
      <div className="grid grid-cols-2 gap-x-4">
        <TextField name="company_phone" label="Phone" value={settings.company_phone} typed={v} type="tel" />
        <TextField name="company_email" label="Email" value={settings.company_email} typed={v} type="email" />
      </div>
      <TextField
        name="sender_email"
        label="Sender email (estimates and invoices will be emailed from this address)"
        value={settings.sender_email}
        typed={v}
        type="email"
      />
      <FieldGroup>
        <Label htmlFor="payment_instructions">Payment instructions</Label>
        <Textarea
          id="payment_instructions"
          name="payment_instructions"
          rows={3}
          placeholder="e.g. Checks payable to …, or pay by Zelle to …"
          defaultValue={v?.payment_instructions ?? settings.payment_instructions}
        />
      </FieldGroup>
      <SaveRow state={state} />
    </form>
  );
}

/** The picker and the text box set the same colour; the message and preview follow it as it changes. */
export function AccentColourForm({ accent }: { accent: string }) {
  const [state, formAction] = useActionState(saveAccentColour, initialState);
  const [typed, setTyped] = useState(accent);
  const hex = normaliseAccent(typed);
  const problem = accentError(hex);
  return (
    <form action={formAction} className="max-w-lg space-y-4">
      <div>
        <Label htmlFor="accent_color">Colour (# and six letters or digits)</Label>
        <div className="flex items-center gap-2">
          <input
            type="color"
            aria-label="Pick a colour"
            value={/^#[0-9a-f]{6}$/.test(hex) ? hex : accent}
            onChange={(e) => setTyped(e.target.value)}
            className="h-11 w-14 shrink-0 rounded-lg border border-slate-500 bg-white p-0.5"
          />
          <div className="w-36">
            <Input
              id="accent_color"
              name="accent_color"
              value={typed}
              onChange={(e) => setTyped(e.target.value)}
              autoComplete="off"
              spellCheck={false}
              aria-invalid={problem !== null}
              aria-describedby="accent_color_message"
            />
          </div>
          <Button type="button" variant="ghost" onClick={() => setTyped(DEFAULT_ACCENT)}>
            Use the default blue
          </Button>
        </div>
        <p
          id="accent_color_message"
          aria-live="polite"
          className={problem ? "mt-2 text-sm text-red-700" : "mt-2 text-sm text-slate-600"}
        >
          {problem ?? "White text is readable on this colour."}
        </p>
      </div>
      {!problem && (
        <div className="flex flex-wrap items-center gap-3 rounded-lg border border-line bg-page p-3 font-semibold">
          <span className="text-slate-600">Preview</span>
          <span className="rounded-lg px-4 py-2 text-white" style={{ background: hex }}>
            Button
          </span>
          <span style={{ color: accentShades(hex).link }}>Link</span>
        </div>
      )}
      {/* The message above already says what's wrong, so a refused colour isn't repeated here. */}
      <SaveRow state={problem ? initialState : state} disabled={problem !== null} />
    </form>
  );
}

export function LogoForm({ logoPath }: { logoPath: string | null }) {
  const [state, formAction] = useActionState(uploadLogo, initialState);
  return (
    <div className="max-w-lg space-y-4">
      {logoPath ? (
        <div className="flex items-center gap-4">
          <CompanyLogo path={logoPath} className="h-16 w-auto max-w-48 rounded-lg border border-slate-200 object-contain p-1" />
          <ConfirmButton
            action={removeLogo}
            label="Remove logo"
            question="Remove the logo?"
            confirmLabel="Remove logo"
          />
        </div>
      ) : (
        <p className="text-sm text-slate-600">No logo yet.</p>
      )}
      <form action={formAction} className="space-y-3">
        <Input
          name="logo"
          type="file"
          accept="image/png,image/jpeg,image/webp"
          required
          aria-label="Logo file"
          className="file:mr-3 file:rounded-md file:border-0 file:bg-slate-100 file:px-3 file:py-1 file:font-semibold file:text-slate-900"
        />
        <SaveRow state={state} label={logoPath ? "Replace logo" : "Upload logo"} />
      </form>
    </div>
  );
}

export function WordingSettingsForm({ settings }: { settings: CompanySettings }) {
  const [state, formAction] = useSettingsForm(saveWordingSettings);
  const v = state.values;
  const area = (name: keyof CompanySettings & string, label: string, rows: number) => (
    <FieldGroup>
      <Label htmlFor={name}>{label}</Label>
      <Textarea id={name} name={name} rows={rows} defaultValue={v?.[name] ?? String(settings[name] ?? "")} />
    </FieldGroup>
  );
  return (
    <form action={formAction} className="max-w-2xl">
      <PlaceholderHelp />
      {area("estimate_allowance_text", "Estimate: allowance paragraph (shown only with an allowance)", 6)}
      {area("estimate_payment_terms_text", "Estimate: payment terms", 5)}
      {area("estimate_approval_text", "Estimate: approval and scheduling", 4)}
      {area("invoice_message", "Invoice: message (shown at the bottom; leave blank for none)", 2)}
      <SaveRow state={state} />
    </form>
  );
}

/** The standard contract wording, named as in app_settings (contract_overview_text, …). */
export function ContractWordingForm({ wording }: { wording: ContractWording }) {
  const [state, formAction] = useSettingsForm(saveContractWording);
  const v = state.values;
  return (
    <form action={formAction} className="max-w-2xl">
      <PlaceholderHelp placeholders={CONTRACT_PLACEHOLDERS} />
      {CONTRACT_WORDING_FIELDS.map(({ name, label }) => {
        const column = settingsColumn(name);
        return (
          <FieldGroup key={name}>
            <Label htmlFor={column}>{label}</Label>
            <Textarea
              id={column}
              name={column}
              rows={name === "pet_waste_text" || name === "overview_text" || name === "additional_services_text" ? 6 : 3}
              defaultValue={v?.[column] ?? wording[name]}
            />
          </FieldGroup>
        );
      })}
      <SaveRow state={state} />
    </form>
  );
}

export function DocumentSettingsForm({ settings }: { settings: CompanySettings }) {
  const [state, formAction] = useSettingsForm(saveDocumentSettings);
  const v = state.values;
  return (
    <form action={formAction} className="max-w-lg">
      <div className="grid grid-cols-3 gap-x-4">
        <TextField
          name="default_tax_rate"
          label="Default tax rate"
          value={settings.default_tax_rate}
          typed={v}
          type="number"
          step="0.0001"
          min={0}
          max={1}
          required
        />
        <TextField
          name="estimate_valid_days"
          label="Estimate valid (days)"
          value={settings.estimate_valid_days}
          typed={v}
          type="number"
          step={1}
          min={0}
          required
        />
        <TextField
          name="invoice_due_days"
          label="Invoice due (days)"
          value={settings.invoice_due_days}
          typed={v}
          type="number"
          step={1}
          min={0}
          required
        />
      </div>
      <p className="-mt-2 mb-4 text-xs text-slate-600">Tax rate as a fraction: 0.07 is 7%, 0 is no tax.</p>
      <div className="grid grid-cols-2 gap-x-4">
        <TextField
          name="next_project_number"
          label="Next project number (P)"
          value={settings.next_project_number}
          typed={v}
          type="number"
          step={1}
          min={1}
          required
        />
        <TextField
          name="next_maintenance_number"
          label="Next maintenance invoice number (M)"
          value={settings.next_maintenance_number}
          typed={v}
          type="number"
          step={1}
          min={1}
          required
        />
      </div>
      {/* The next numbers as loaded: only one changed on the form is saved. */}
      <input type="hidden" name="loaded_next_project_number" value={settings.next_project_number} />
      <input type="hidden" name="loaded_next_maintenance_number" value={settings.next_maintenance_number} />
      <SaveRow state={state} />
    </form>
  );
}
