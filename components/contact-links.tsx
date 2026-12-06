import { mailtoHref, mapHref, telHref } from "@/lib/contact/links";

// On a phone the link is 44px high, so it's easy to tap.
const linkClasses = "inline-block max-w-full py-3 text-primary hover:underline md:inline md:py-0";

/** A phone number that opens the calling app; plain text if it isn't one plain number. */
export function PhoneLink({ phone }: { phone: string }) {
  const href = telHref(phone);
  if (!href) return <span>{phone}</span>;
  return (
    <a href={href} className={linkClasses}>
      {phone}
    </a>
  );
}

/** A property's address that opens it on a map. */
export function AddressLink({ address }: { address: string }) {
  const href = mapHref(address);
  if (!href) return <span>{address}</span>;
  return (
    <a href={href} target="_blank" rel="noreferrer" className={linkClasses}>
      {address}
    </a>
  );
}

/** An email address that opens a new message to it; plain text if it isn't one address. */
export function EmailLink({ email }: { email: string }) {
  const href = mailtoHref(email);
  if (!href) return <span>{email}</span>;
  return (
    <a href={href} className={linkClasses}>
      {email}
    </a>
  );
}
