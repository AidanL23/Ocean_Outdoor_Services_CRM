import Link from "next/link";
import { supabase } from "@/lib/supabase/server";
import { Table, Thead, Th, Tr, Td } from "@/components/ui/table";
import { StatusBadge } from "@/components/ui/status-badge";
import { RowLink } from "@/components/ui/row-link";
import { inkLinkClasses, tapLinkClasses } from "@/components/ui/card";
import { invoiceNumberLabel } from "@/lib/invoices/format";
import { listedDocument } from "@/lib/invoices/owed";
import { formatDate, monthKey } from "@/lib/agreements/schedule";
import { formatMoney, roundCents } from "@/lib/documents/totals";
import { previousMonth } from "@/lib/invoices/maintenance";
import { calendarDate } from "@/lib/contact/last-contact";
import { APP_TIME_ZONE } from "@/lib/time-zone";
import { cn, plural } from "@/lib/utils";
import { InvoicesHeader } from "./invoices-header";

export const dynamic = "force-dynamic";

export default async function InvoicesPage() {
  const { data, error } = await supabase
    .from("invoices")
    .select(
      "id, document_type, number, title, invoice_date, due_date, status, tax_rate, clients(name), jobs(title), invoice_line_items(qty, unit_price, discount_pct), payments(amount)"
    )
    .eq("document_type", "invoice")
    .order("invoice_number", { ascending: false });

  if (error) throw new Error(error.message);
  const today = calendarDate(new Date(), APP_TIME_ZONE);
  const invoices = data.map((inv) => {
    const listed = listedDocument(inv, today);
    // Still owed: unpaid, and payments don't cover it yet.
    const owing = inv.status === "unpaid" && listed.amountDue > 0;
    return { ...inv, listed, owing, about: inv.title ?? inv.jobs?.title ?? null };
  });
  const owing = invoices.filter((i) => i.owing);
  const overdue = owing.filter((i) => i.listed.overdue);
  const sum = (list: typeof invoices) => roundCents(list.reduce((total, i) => total + i.listed.amountDue, 0));

  return (
    <div>
      <InvoicesHeader defaultMonth={previousMonth(today)} maxMonth={monthKey(today)} />

      {invoices.length === 0 ? (
        <p className="text-slate-600">No invoices yet.</p>
      ) : (
        <>
          {/* The page's lead: what is owed (the same rule as the dashboard). */}
          <section
            aria-label="What is owed"
            className="mb-4 flex flex-wrap gap-x-14 gap-y-3 rounded-xl border border-panel-edge bg-panel px-5 py-4"
          >
            <div>
              <div className="font-semibold text-slate-700">Amount due</div>
              <div className="text-[30px] font-bold leading-tight tabular-nums">{formatMoney(sum(owing))}</div>
              <div className="text-slate-700">{owing.length > 0 ? plural(owing.length, "unpaid invoice") : "Nothing unpaid"}</div>
            </div>
            {overdue.length > 0 && (
              <div>
                <div className="font-semibold text-slate-700">Overdue</div>
                <div className="text-[30px] font-bold leading-tight tabular-nums text-red-900">{formatMoney(sum(overdue))}</div>
                <div className="text-slate-700">{plural(overdue.length, "invoice")}</div>
              </div>
            )}
          </section>

          {/* Phones get one row per invoice: too many columns for a table. */}
          <ul className="divide-y divide-slate-200 rounded-xl border border-line bg-white px-4 md:hidden">
            {invoices.map((inv) => (
              <li key={inv.id}>
                <RowLink
                  href={`/invoices/${inv.id}`}
                  className="py-3"
                  title={inv.clients?.name ?? "—"}
                  detail={`${invoiceNumberLabel(inv.number)} · ${inv.listed.when}`}
                  aside={
                    <>
                      <span className="font-bold tabular-nums">
                        {formatMoney(inv.owing ? inv.listed.amountDue : inv.listed.total)}
                      </span>
                      <StatusBadge status={inv.listed.shownStatus} />
                    </>
                  }
                />
              </li>
            ))}
          </ul>

          <div className="hidden md:block">
            <Table>
              <Thead>
                <Th>Client</Th>
                <Th>Invoice</Th>
                <Th>Date</Th>
                <Th>Due</Th>
                <Th className="text-right">Total</Th>
                <Th className="text-right">Still due</Th>
                <Th>Status</Th>
              </Thead>
              <tbody>
                {invoices.map((inv) => (
                  <Tr key={inv.id}>
                    <Td>
                      <Link
                        href={`/invoices/${inv.id}`}
                        // The client's name opens the invoice: say which one.
                        aria-label={`${inv.clients?.name ?? "No client"}, invoice ${invoiceNumberLabel(inv.number)}`}
                        className={cn(tapLinkClasses, "text-[15px]", inkLinkClasses)}
                      >
                        {inv.clients?.name ?? "—"}
                      </Link>
                      {inv.about && <div className="text-slate-600">{inv.about}</div>}
                    </Td>
                    <Td className="whitespace-nowrap">{invoiceNumberLabel(inv.number)}</Td>
                    <Td className="whitespace-nowrap">{formatDate(inv.invoice_date)}</Td>
                    <Td className="whitespace-nowrap">{inv.due_date ? formatDate(inv.due_date) : "—"}</Td>
                    <Td className="whitespace-nowrap text-right tabular-nums">{formatMoney(inv.listed.total)}</Td>
                    <Td className="whitespace-nowrap text-right tabular-nums">
                      {inv.owing ? <b>{formatMoney(inv.listed.amountDue)}</b> : <span className="text-slate-500">—</span>}
                    </Td>
                    <Td>
                      <StatusBadge status={inv.listed.shownStatus} />
                    </Td>
                  </Tr>
                ))}
              </tbody>
            </Table>
          </div>
        </>
      )}
    </div>
  );
}
