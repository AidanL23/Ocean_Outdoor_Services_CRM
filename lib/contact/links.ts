/**
 * The tel: link for a phone number, or null when the value isn't one plain number (an
 * extension, two numbers or a note would dial the wrong number, so they stay as text).
 */
export function telHref(phone: string): string | null {
  if (!/^\+?[0-9\s().-]+$/.test(phone.trim())) return null;
  const digits = phone.replace(/[^0-9+]/g, "");
  const count = digits.replace("+", "").length;
  return count >= 7 && count <= 15 ? `tel:${digits}` : null;
}

/** A map search for a property's address, or null when it's blank. */
export function mapHref(address: string): string | null {
  const value = address.trim();
  return value ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(value)}` : null;
}

/** The mailto: link for an email address, or null when the value isn't one plain address. */
export function mailtoHref(email: string): string | null {
  const value = email.trim();
  return /^[^\s@/?,;:<>%&#=]+@[^\s@/?,;:<>%&#=]+\.[^\s@/?,;:<>%&#=]+$/.test(value) ? `mailto:${value}` : null;
}
