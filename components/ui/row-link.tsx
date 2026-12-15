import Link from "next/link";
import { cn } from "@/lib/utils";

/** "›" at the end of a row that leads somewhere. */
export function Chevron() {
  return (
    <svg
      aria-hidden="true"
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="shrink-0 text-slate-500"
    >
      <path d="M9 6l6 6-6 6" />
    </svg>
  );
}

/**
 * A list row that is one link (Phase 8e): a bold title with a grey line under it, and what
 * goes on the right (an amount over its badge, a chevron). The title underlines on hover and
 * focus. Put it in an <li>, e.g. inside CardRows.
 */
export function RowLink({
  href,
  title,
  detail,
  before,
  aside,
  chevron = false,
  lead = false,
  className,
}: {
  href: string;
  title: React.ReactNode;
  detail?: React.ReactNode;
  /** On the left of the title, e.g. a visit's day. */
  before?: React.ReactNode;
  aside?: React.ReactNode;
  chevron?: boolean;
  /** Larger, for a page's lead panel. */
  lead?: boolean;
  className?: string;
}) {
  return (
    <Link href={href} className={cn("group flex items-center gap-3 text-ink", lead ? "py-3" : "py-2.5", className)}>
      {before}
      <span className="min-w-0 flex-1">
        <span
          className={cn(
            "group-hover:underline group-focus-visible:underline",
            lead ? "text-[17px] font-bold" : "font-semibold"
          )}
        >
          {title}
        </span>
        {detail && <span className={cn("block", lead ? "text-slate-700" : "text-slate-600")}>{detail}</span>}
      </span>
      {aside && <span className="flex shrink-0 flex-col items-end gap-0.5 text-right">{aside}</span>}
      {chevron && <Chevron />}
    </Link>
  );
}
