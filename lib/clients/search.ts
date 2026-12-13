// The clients list's search and its address (/clients?q=maple&status=active). Pure, unit
// tested in search.test.ts.

import type { ClientSort } from "@/lib/contact/last-contact";

export type ClientsView = {
  q: string;
  status: string | null;
  /** A service type's id: clients with an active agreement of that type. */
  type: string | null;
  sort: ClientSort;
};

/** The clients list's address for a search, filters and sort. Defaults are left out. */
export function clientsHref({ q, status, type, sort }: ClientsView): string {
  const params = new URLSearchParams();
  if (q) params.set("q", q);
  if (status) params.set("status", status);
  if (type) params.set("type", type);
  if (sort !== "name") params.set("sort", sort);
  const query = params.toString();
  return query ? `/clients?${query}` : "/clients";
}

export type SearchableClient = {
  name: string;
  phone: string | null;
  email: string | null;
  addresses: readonly string[];
};

const clean = (text: string) => text.trim().replace(/\s+/g, " ").toLowerCase();

/** Digits only, without a leading 1 on a full US number. */
function phoneDigits(text: string): string {
  const digits = text.replace(/\D/g, "");
  return digits.length === 11 && digits.startsWith("1") ? digits.slice(1) : digits;
}

/** Fewer digits than this would match nearly every phone number. */
const MIN_PHONE_DIGITS = 3;

/**
 * Whether a client matches the search: part of the name, email, phone number (digits only,
 * so "5550142" finds "(555) 555-0142") or a property's address, in any case. A blank search
 * matches everyone. `address` is the matching address when only an address matched, so the
 * list can show why the client is there.
 */
export function matchClient(client: SearchableClient, search: string): { matches: boolean; address: string | null } {
  const text = clean(search);
  if (!text) return { matches: true, address: null };

  const has = (value: string | null) => value !== null && clean(value).includes(text);
  // "12 Maple" isn't a phone number, so its digits aren't looked up as one.
  const digits = /^[\d\s().+-]+$/.test(text) ? phoneDigits(text) : "";
  const phoneMatches =
    digits.length >= MIN_PHONE_DIGITS && client.phone !== null && phoneDigits(client.phone).includes(digits);
  if (has(client.name) || has(client.email) || phoneMatches) return { matches: true, address: null };

  const address = client.addresses.find(has) ?? null;
  return { matches: address !== null, address };
}
