/**
 * The tel: link for a phone number, or null when the value isn't one plain number (an
 * extension, two numbers or a note would dial the wrong number, so they stay as text).
 */
export function telHref(phone: string): string | null {
  // A "+" only starts a number. Without one the number is local (7 to 11 digits, so two
  // short numbers run together don't pass); with one it's international (up to 15).
  if (!/^(\+[0-9\s().-]+|[0-9\s().-]+)$/.test(phone.trim())) return null;
  const digits = phone.replace(/[^0-9+]/g, "");
  const count = digits.replace("+", "").length;
  const max = digits.startsWith("+") ? 15 : 11;
  return count >= 7 && count <= max ? `tel:${digits}` : null;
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
