import { cn } from "@/lib/utils";
import { TONE } from "@/lib/badge-tones";
import { CLIENT_STATUSES } from "@/lib/clients/status";
import { AGREEMENT_STATUSES, VISIT_STATUSES } from "@/lib/agreements/constants";

export const badgeClasses = "inline-block whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-semibold";

const { green: GREEN, amber: AMBER, blue: BLUE, red: RED, grey: GREY } = TONE;
const fallbackColor = GREY;

// Job and invoice statuses. Client statuses live in lib/clients/status.ts.
const colorMap: Record<string, string> = {
  estimate: AMBER,
  scheduled: BLUE,
  in_progress: BLUE,
  completed: GREY,
  invoiced: GREY,
  archived: GREY,
  unpaid: AMBER,
  // Not a saved status: an unpaid invoice past its due date (the dashboard).
  overdue: RED,
  paid: GREEN,
  void: `${GREY} line-through`,
  uncollectible: RED,
  // Estimates (lib/invoices/status.ts)
  draft: GREY,
  sent: BLUE,
  accepted: GREEN,
  declined: RED,
  expired: AMBER,
};

export function StatusBadge({ status }: { status: string | null }) {
  const key = status ?? "unknown";
  const label = key.replace(/_/g, " ");
  return (
    <span className={cn(badgeClasses, "capitalize", colorMap[key] ?? fallbackColor)}>
      {label}
    </span>
  );
}

export function ClientStatusBadge({ status }: { status: string | null }) {
  const match = CLIENT_STATUSES.find((s) => s.value === status);
  return (
    <span className={cn(badgeClasses, match?.badge ?? fallbackColor)}>
      {match?.label ?? status ?? "Unknown"}
    </span>
  );
}

export function AgreementStatusBadge({ status }: { status: string | null }) {
  const match = AGREEMENT_STATUSES.find((s) => s.value === status);
  return (
    <span className={cn(badgeClasses, match?.badge ?? fallbackColor)}>
      {match?.label ?? status ?? "Unknown"}
    </span>
  );
}

export function VisitStatusBadge({ status }: { status: string | null }) {
  const match = VISIT_STATUSES.find((s) => s.value === status);
  return (
    <span className={cn(badgeClasses, match?.badge ?? fallbackColor)}>
      {match?.label ?? status ?? "Unknown"}
    </span>
  );
}
