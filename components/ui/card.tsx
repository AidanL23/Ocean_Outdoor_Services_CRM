import { cn } from "@/lib/utils";

// Padding 16px top and bottom, 20px at the sides (the mockups' 4px plus the title's margin).
export function Card({
  className,
  ...props
}: React.ComponentProps<"div">) {
  return (
    <div
      className={cn(
        "rounded-xl border border-line bg-white px-5 py-4",
        className
      )}
      {...props}
    />
  );
}

export function CardTitle({
  className,
  ...props
}: React.ComponentProps<"h2">) {
  return (
    <h2
      className={cn("mb-3 text-base font-semibold text-slate-900", className)}
      {...props}
    />
  );
}

/** A card with nothing in it yet: the title and the empty message share one line. */
export function EmptyCard({ title, children }: { title: React.ReactNode; children: React.ReactNode }) {
  return (
    <Card className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5">
      <h2 className="text-base font-semibold text-slate-900">{title}</h2>
      <p className="text-slate-600">{children}</p>
    </Card>
  );
}

/**
 * A card title with an action on the right, e.g. "+ New project". The action is 44px
 * high; the negative margin keeps the title and the list below where a plain CardTitle
 * puts them.
 */
export function CardHeader({
  title,
  action,
  plain = false,
}: {
  title: React.ReactNode;
  action?: React.ReactNode;
  /** Heads a section with no card around it, so there is no padding to pull up into. */
  plain?: boolean;
}) {
  return (
    <div className={cn("mb-0.5 flex min-h-11 items-center justify-between gap-2", !plain && "-mt-2.5")}>
      <h2 className="text-base font-semibold text-slate-900">{title}</h2>
      {action}
    </div>
  );
}

/**
 * A card's list: one row per item, each with a divider above it. A row keeps its two
 * sides on one line: give the left side min-w-0 so long text wraps inside it.
 */
export function CardRows({ className, ...props }: React.ComponentProps<"ul">) {
  return <ul className={cn("divide-y divide-slate-200 border-t border-slate-200", className)} {...props} />;
}

/**
 * CardRows for a secondary section with no card around it (Phase 8e), with dividers a shade
 * darker so they show on the grey page.
 */
export function PlainRows({ className, ...props }: React.ComponentProps<"ul">) {
  return <ul className={cn("divide-y divide-[#d5dce7] border-t border-[#d5dce7]", className)} {...props} />;
}

export function CardRow({ className, ...props }: React.ComponentProps<"li">) {
  return <li className={cn("flex justify-between gap-3 py-2.5", className ?? "items-center")} {...props} />;
}

/** Add to a link in a list or header: 44px high on a phone, plain text on a laptop. */
export const tapLinkClasses = "inline-block py-3 md:inline md:py-0";

// Phase 8e: the company colour is for actions, so names and contact details are links in
// dark or grey text, underlined on hover and focus so they still read as links.
/** A name or title that is a link: bold dark text. */
export const inkLinkClasses = "font-semibold text-ink hover:underline focus-visible:underline";
/** A secondary link (phone, email, address): grey text. */
export const softLinkClasses = "text-slate-600 hover:underline focus-visible:underline";

/** The text-style link for a card's action ("+ New agreement"). */
export const cardActionClasses =
  "inline-flex min-h-11 items-center font-semibold text-primary hover:underline";
