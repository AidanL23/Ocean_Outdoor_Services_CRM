import Link from "next/link";
import { invoiceNumberLabel } from "@/lib/invoices/format";
import type { BilledOn } from "@/lib/agreements/load";

/** Which invoice something is on. */
export function BilledTag({ billed }: { billed: BilledOn }) {
  return (
    <Link href={`/invoices/${billed.invoiceId}`} className="text-xs text-emerald-700 hover:underline">
      {billed.number === null ? "on a draft invoice" : `billed on ${invoiceNumberLabel(billed.number)}`}
    </Link>
  );
}
