// Planned visits grouped by month. Used read-only on a draft agreement's page, and with
// remove/restore buttons in the agreement form's preview.

import { cn } from "@/lib/utils";
import { formatDate, groupByMonth, visitTotal } from "@/lib/agreements/schedule";
import { formatMoney } from "@/lib/agreements/format";
import type { VisitStatus } from "@/lib/agreements/constants";

export type VisitChip = {
  date: string;
  price: number;
  /** Added by hand (not from a schedule part). */
  added?: boolean;
  /** Taken out by hand; shown struck through and not counted. */
  removed?: boolean;
  /** Done or skipped visits are marked, and can't be removed. */
  status?: VisitStatus;
};

export function AgreementVisits({
  visits,
  onRemove,
  onRestore,
}: {
  visits: VisitChip[];
  onRemove?: (date: string) => void;
  onRestore?: (date: string) => void;
}) {
  if (visits.length === 0) return <p className="text-slate-600">No visits planned.</p>;
  // In the form, chips with a remove button are 44px high so the × is easy to hit.
  const editable = Boolean(onRemove || onRestore);

  return (
    <div className="space-y-3">
      {groupByMonth(visits).map((group) => {
        const counted = group.visits.filter((v) => !v.removed);
        return (
          <div key={group.month}>
            <div className="mb-1 flex items-baseline justify-between gap-2">
              <span className="font-semibold">{group.label}</span>
              <span className="text-slate-600 tabular-nums">
                {counted.length} {counted.length === 1 ? "visit" : "visits"} ·{" "}
                {formatMoney(visitTotal(counted))}
              </span>
            </div>
            <ul className="flex flex-wrap gap-1.5">
              {group.visits.map((v) => (
                <li
                  key={v.date}
                  className={cn(
                    "inline-flex items-center gap-1 rounded-lg border tabular-nums",
                    editable ? "min-h-11 pl-2.5 pr-1" : "px-2 py-0.5 text-xs",
                    v.removed
                      ? "border-dashed border-slate-300 text-slate-500 line-through"
                      : v.added
                        ? "border-blue-300 bg-blue-50 text-blue-900"
                        : "border-slate-300 bg-white text-slate-900"
                  )}
                  title={`${formatDate(v.date, { weekday: "long", month: "long", day: "numeric", year: "numeric" })} · ${formatMoney(v.price)}${v.added ? " · added by hand" : ""}${v.removed ? " · removed" : ""}${v.status ? ` · ${v.status}` : ""}`}
                >
                  {formatDate(v.date, { weekday: "short", month: "short", day: "numeric" })}
                  {v.status === "done" && <span className="pr-1.5 font-semibold text-green-800">✓ done</span>}
                  {v.status === "skipped" && <span className="pr-1.5 font-semibold text-amber-800">skipped</span>}
                  {v.status && v.status !== "planned"
                    ? null
                    : v.removed
                    ? onRestore && (
                        <button
                          type="button"
                          onClick={() => onRestore(v.date)}
                          className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-md text-base text-slate-600 hover:bg-slate-100 hover:text-primary"
                          aria-label={`Restore ${formatDate(v.date)}`}
                        >
                          ↺
                        </button>
                      )
                    : onRemove && (
                        <button
                          type="button"
                          onClick={() => onRemove(v.date)}
                          className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-md text-base text-slate-600 hover:bg-slate-100 hover:text-red-800"
                          aria-label={`Remove ${formatDate(v.date)}`}
                        >
                          ×
                        </button>
                      )}
                </li>
              ))}
            </ul>
          </div>
        );
      })}
    </div>
  );
}
