import { mailtoHref, telHref } from "@/lib/contact/links";

const linkClasses = "text-primary hover:underline";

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
