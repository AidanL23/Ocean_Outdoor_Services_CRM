import { cn } from "@/lib/utils";

// 16px text on a phone: iPhones zoom the page when a smaller field is focused.
const controlClasses =
  "min-h-11 w-full rounded-lg border border-slate-500 bg-white px-3 py-2 text-base md:text-sm text-slate-900 placeholder:text-slate-500 disabled:bg-slate-100";

export function Input({
  className,
  ...props
}: React.ComponentProps<"input">) {
  return <input className={cn(controlClasses, className)} {...props} />;
}

export function Textarea({
  className,
  ...props
}: React.ComponentProps<"textarea">) {
  return <textarea className={cn(controlClasses, className)} {...props} />;
}

export function Select({
  className,
  ...props
}: React.ComponentProps<"select">) {
  return <select className={cn(controlClasses, className)} {...props} />;
}

export function Label({
  className,
  ...props
}: React.ComponentProps<"label">) {
  return (
    <label
      className={cn("mb-1 block text-sm font-semibold text-slate-900", className)}
      {...props}
    />
  );
}

export function FieldGroup({ children }: { children: React.ReactNode }) {
  return <div className="mb-4">{children}</div>;
}

/** A radio button's or checkbox's label: the whole line is a 44px target. */
export const choiceClasses = "inline-flex min-h-11 items-center gap-2";
/** The radio button or checkbox inside it. */
export const choiceInputClasses = "size-[18px] shrink-0";
