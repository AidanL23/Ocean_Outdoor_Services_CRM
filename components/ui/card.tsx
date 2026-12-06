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
export function CardHeader({ title, action }: { title: React.ReactNode; action?: React.ReactNode }) {
  return (
    <div className="-mt-2.5 mb-0.5 flex min-h-11 items-center justify-between gap-2">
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

export function CardRow({ className, ...props }: React.ComponentProps<"li">) {
  return <li className={cn("flex justify-between gap-3 py-2.5", className ?? "items-center")} {...props} />;
}

/** Add to a link in a list or header: 44px high on a phone, plain text on a laptop. */
export const tapLinkClasses = "inline-block py-3 md:inline md:py-0";

/** The text-style link for a card's action ("+ New agreement"). */
export const cardActionClasses =
  "inline-flex min-h-11 items-center font-semibold text-primary hover:underline";
