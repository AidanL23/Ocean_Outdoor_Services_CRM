// The standard wording of maintenance contracts (Phase 6b). Settings hold it with
// {placeholders}; each contract keeps its own copy, which can be edited. Filling in uses
// lib/documents/wording.ts. Pure, unit tested in wording.test.ts.

export const CONTRACT_PLACEHOLDERS = [
  { key: "company_name", help: "the company name from settings" },
  { key: "company_phone", help: "the company phone from settings" },
  { key: "company_email", help: "the company email from settings" },
  { key: "client_name", help: "the client's name" },
  { key: "property", help: "the property's street address" },
  { key: "service_type", help: "the agreement's service type, in lower case" },
  { key: "start_date", help: "the agreement's start date" },
  { key: "end_date", help: "the agreement's end date" },
  { key: "visit_count", help: "the number of visits" },
  { key: "total", help: "the total of the visits" },
  { key: "monthly_price", help: "the monthly price (flat monthly agreements)" },
] as const;

export type ContractPlaceholder = (typeof CONTRACT_PLACEHOLDERS)[number]["key"];
export const CONTRACT_PLACEHOLDER_KEYS: readonly string[] = CONTRACT_PLACEHOLDERS.map((p) => p.key);

/** The wording a contract keeps, in the order it is printed; the columns of agreement_contracts. */
export const CONTRACT_WORDING_FIELDS = [
  { name: "overview_text", label: "Overview" },
  { name: "objective_text", label: "The objective" },
  { name: "billing_text", label: "Billing note (under the pricing table)" },
  { name: "additional_services_text", label: "Additional services" },
  { name: "pet_waste_text", label: "Pet waste fee policy (left out when blank)" },
  { name: "contact_text", label: "Contact (under the signature line)" },
  { name: "footer_text", label: "Footer (on every page)" },
  { name: "calendar_note_text", label: "Calendar note" },
] as const;

export type ContractWordingField = (typeof CONTRACT_WORDING_FIELDS)[number]["name"];
export type ContractWording = Record<ContractWordingField, string>;

/** The settings column of each contract wording field (app_settings.contract_overview_text, …). */
export function settingsColumn(field: ContractWordingField): `contract_${ContractWordingField}` {
  return `contract_${field}`;
}

export type TextBlock = { kind: "paragraph"; text: string } | { kind: "bullets"; items: string[] };

/**
 * Text as paragraphs and bullet lists: a line starting with "- " (or "• ") is a bullet, and
 * bullets on consecutive lines form one list. A blank line separates paragraphs; other
 * lines next to each other stay one paragraph, with their line break.
 */
export function textBlocks(text: string): TextBlock[] {
  const blocks: TextBlock[] = [];
  let lines: string[] = [];
  const flush = () => {
    if (lines.length > 0) blocks.push({ kind: "paragraph", text: lines.join("\n") });
    lines = [];
  };
  for (const raw of text.replace(/\r\n/g, "\n").split("\n")) {
    const line = raw.trim();
    const bullet = line.match(/^[-•]\s+(.*)$/);
    if (bullet) {
      flush();
      const last = blocks[blocks.length - 1];
      if (last?.kind === "bullets") last.items.push(bullet[1]);
      else blocks.push({ kind: "bullets", items: [bullet[1]] });
    } else if (line === "") {
      flush();
      // A blank line also ends a list, so the next bullets start a new one.
      blocks.push({ kind: "paragraph", text: "" });
    } else {
      lines.push(line);
    }
  }
  flush();
  return blocks.filter((b) => b.kind === "bullets" || b.text !== "");
}
