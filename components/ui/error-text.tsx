import { cn } from "@/lib/utils";

/** A form action's error message; nothing when there is none. */
export function ErrorText({ error, className }: { error: string | null; className?: string }) {
  return error ? (
    <p aria-live="polite" className={cn("text-sm text-red-700", className)}>
      {error}
    </p>
  ) : null;
}
