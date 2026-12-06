import Link from "next/link";
import { cn } from "@/lib/utils";

const variantClasses = {
  primary: "bg-primary text-white hover:bg-primary-hover",
  secondary: "bg-white text-slate-900 border border-slate-400 hover:bg-slate-50",
  danger: "bg-red-700 text-white hover:bg-red-800",
  ghost: "text-slate-700 hover:bg-slate-100",
  // Rare or destructive actions (Delete, Void): quiet grey text, with a confirm step.
  quiet: "text-slate-600 hover:bg-slate-100 hover:text-red-800",
};

// md for actions (44px high); sm for buttons inside a row (Edit, Remove): 32px high on a
// laptop, 44px on a phone.
const sizeClasses = {
  md: "min-h-11 px-4 py-2 text-sm",
  sm: "min-h-11 px-3 py-1 text-xs md:min-h-8 md:px-2.5",
};

const baseClasses =
  "inline-flex items-center justify-center gap-2 rounded-lg font-semibold transition-colors disabled:opacity-50 disabled:pointer-events-none";

type Variant = keyof typeof variantClasses;
export type ButtonSize = keyof typeof sizeClasses;

/** Button classes for an element that can't be a <Button>, e.g. a plain <a> to a download. */
export function buttonClasses(variant: Variant = "primary", className?: string, size: ButtonSize = "md") {
  return cn(baseClasses, sizeClasses[size], variantClasses[variant], className);
}

export function Button({
  variant = "primary",
  size = "md",
  className,
  ...props
}: React.ComponentProps<"button"> & { variant?: Variant; size?: ButtonSize }) {
  return <button className={buttonClasses(variant, className, size)} {...props} />;
}

export function LinkButton({
  variant = "primary",
  size = "md",
  className,
  href,
  ...props
}: React.ComponentProps<typeof Link> & { variant?: Variant; size?: ButtonSize }) {
  return <Link href={href} className={buttonClasses(variant, className, size)} {...props} />;
}
