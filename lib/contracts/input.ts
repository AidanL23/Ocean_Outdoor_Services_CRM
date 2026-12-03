// Parsing the contract wording forms (Phase 6b): a contract's own wording, and the
// standard wording in settings. Pure, unit tested in input.test.ts.

import type { Parsed } from "@/lib/invoices/input";
import { unknownPlaceholders } from "@/lib/documents/wording";
import { CONTRACT_PLACEHOLDER_KEYS, CONTRACT_WORDING_FIELDS, settingsColumn, type ContractWording } from "./wording";

type FormLike = { get(name: string): FormDataEntryValue | null };

/**
 * The eight wording fields, named as on a contract's edit page ("overview_text") or, with
 * `settings`, as in app_settings ("contract_overview_text"). Blank is allowed (that part is
 * left out); an unknown {placeholder} is refused.
 */
export function parseContractWordingForm(form: FormLike, { settings = false } = {}): Parsed<ContractWording> {
  const value = {} as ContractWording;
  for (const { name, label } of CONTRACT_WORDING_FIELDS) {
    const text = String(form.get(settings ? settingsColumn(name) : name) ?? "")
      .replace(/\r\n/g, "\n")
      .trim();
    const unknown = unknownPlaceholders(text, CONTRACT_PLACEHOLDER_KEYS);
    if (unknown.length > 0) {
      const what = label.replace(/ \(.*\)$/, "").toLowerCase();
      return { ok: false, error: `The ${what} has an unknown placeholder: ${unknown.map((k) => `{${k}}`).join(", ")}.` };
    }
    value[name] = text;
  }
  return { ok: true, value };
}
