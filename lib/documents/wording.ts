// Standard wording on estimates and invoices (Phase 6a). Settings hold the wording with
// {placeholders}; each document keeps its own copy, which can be edited, and the
// placeholders are filled in from the document's numbers whenever it is shown.
// Pure, unit tested in wording.test.ts.

export const PLACEHOLDERS = [
  { key: "company_name", help: "the company name from settings" },
  { key: "expected_price", help: "the expected price (lines plus tax)" },
  { key: "allowance", help: "the unforeseen-conditions allowance" },
  { key: "max_price", help: "the expected price plus the allowance" },
  { key: "deposit", help: "the deposit" },
  { key: "deposit_description", help: "what the deposit covers" },
  { key: "balance", help: "the expected price minus the deposit" },
  { key: "payment_method", help: "the payment method line" },
  { key: "good_until", help: "the estimate's good-until date" },
] as const;

export type PlaceholderKey = (typeof PLACEHOLDERS)[number]["key"];
export type WordingValues = Record<PlaceholderKey, string>;

const PLACEHOLDER = /\{([a-z_]+)\}/g;

function isKey(key: string): key is PlaceholderKey {
  return PLACEHOLDERS.some((p) => p.key === key);
}

/**
 * The text with every {placeholder} that has a value replaced; others are left as typed.
 * Estimates and invoices use WordingValues; contracts their own (lib/contracts/wording.ts).
 */
export function fillWording(text: string, values: Readonly<Record<string, string>>): string {
  return text.replace(PLACEHOLDER, (match, key: string) => (Object.hasOwn(values, key) ? values[key] : match));
}

/**
 * Placeholders in the text that aren't known, e.g. a typo like {deposti}. Known are the
 * estimate placeholders, or the keys given (a contract's).
 */
export function unknownPlaceholders(text: string, keys?: readonly string[]): string[] {
  const known = (key: string) => (keys ? keys.includes(key) : isKey(key));
  const unknown = [...text.matchAll(PLACEHOLDER)].map((m) => m[1]).filter((key) => !known(key));
  return [...new Set(unknown)];
}

const DEPOSIT = /\{deposit(_description)?\}/;

/**
 * The wording for a document with no deposit: a paragraph that starts with a sentence about
 * the deposit ({deposit} or {deposit_description}) is left out, and elsewhere just that
 * sentence, so it doesn't ask for a "$0" deposit. Paragraphs without one stay as typed.
 */
export function withoutDeposit(text: string): string {
  return paragraphs(text)
    .map((paragraph) => {
      if (!DEPOSIT.test(paragraph)) return paragraph;
      const sentences = paragraph.split(/(?<=[.!?])\s+/);
      if (DEPOSIT.test(sentences[0])) return "";
      return sentences.filter((s) => !DEPOSIT.test(s)).join(" ");
    })
    .filter(Boolean)
    .join("\n\n");
}

/** Text split into paragraphs at blank lines; single line breaks stay inside a paragraph. */
export function paragraphs(text: string | null | undefined): string[] {
  return (text ?? "")
    .split(/\r?\n\s*\r?\n/)
    .map((p) => p.trim())
    .filter(Boolean);
}
