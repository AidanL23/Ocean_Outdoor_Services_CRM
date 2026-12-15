import { RowLink } from "@/components/ui/row-link";
import { StatusBadge } from "@/components/ui/status-badge";
import { documentPath } from "@/lib/documents/paths";
import { formatMoney } from "@/lib/documents/totals";
import { invoiceNumberLabel } from "@/lib/invoices/format";
import type { ListedDocument } from "@/lib/invoices/owed";

/**
 * An estimate or invoice in a list (client and project pages, Phase 8e): the whole row opens
 * it, with its number and date or due date under the title, and its total over its status
 * ("Overdue" when it is).
 */
export function DocumentRow({
  id,
  type,
  number,
  title,
  listed,
}: {
  id: string;
  type: string;
  number: string | null;
  title: React.ReactNode;
  listed: ListedDocument;
}) {
  return (
    <li>
      <RowLink
        href={documentPath(type, id)}
        title={title}
        detail={`${invoiceNumberLabel(number)} · ${listed.detail}`}
        aside={
          <>
            <span className="font-bold tabular-nums">{formatMoney(listed.total)}</span>
            <StatusBadge status={listed.shownStatus} />
          </>
        }
      />
    </li>
  );
}
