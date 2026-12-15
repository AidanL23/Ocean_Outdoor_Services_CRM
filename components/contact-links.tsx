import { mailtoHref, mapHref, telHref } from "@/lib/contact/links";
import { softLinkClasses } from "@/components/ui/card";
import { cn } from "@/lib/utils";

// On a phone the link is 44px high, so it's easy to tap. Grey by default (Phase 8e): pass
// `tone` for another colour, e.g. inkLinkClasses for a property's address.
const sizeClasses = "inline-block max-w-full py-3 md:inline md:py-0";

/** A phone number that opens the calling app; plain text if it isn't one plain number. */
export function PhoneLink({ phone, icon = false }: { phone: string; /** A small phone before the number. */ icon?: boolean }) {
  const href = telHref(phone);
  if (!href) return <span>{phone}</span>;
  return (
    <a href={href} className={cn(sizeClasses, softLinkClasses, icon && "inline-flex items-center gap-1.5 md:inline-flex")}>
      {icon && (
        <svg
          aria-hidden="true"
          width="15"
          height="15"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
          className="shrink-0"
        >
          <path d="M7 3h10v18H7z" />
          <path d="M11 18h2" />
        </svg>
      )}
      {phone}
    </a>
  );
}

/** A property's address that opens it on a map. */
export function AddressLink({ address, tone = softLinkClasses }: { address: string; tone?: string }) {
  const href = mapHref(address);
  if (!href) return <span>{address}</span>;
  return (
    <a href={href} target="_blank" rel="noreferrer" className={cn(sizeClasses, tone)}>
      {address}
    </a>
  );
}

/** An email address that opens a new message to it; plain text if it isn't one address. */
export function EmailLink({ email }: { email: string }) {
  const href = mailtoHref(email);
  if (!href) return <span>{email}</span>;
  return (
    <a href={href} className={cn(sizeClasses, softLinkClasses)}>
      {email}
    </a>
  );
}
