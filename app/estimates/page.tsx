import Link from "next/link";
import { PageHeader } from "@/components/ui/page-header";
import { supabase } from "@/lib/supabase/server";
import { tapLinkClasses } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import { Table, Thead, Th, Tr, Td } from "@/components/ui/table";
import { StatusBadge } from "@/components/ui/status-badge";
import { formatDate } from "@/lib/agreements/schedule";
import { invoiceNumberLabel } from "@/lib/invoices/format";
import { documentTotals, formatMoney } from "@/lib/documents/totals";

export const dynamic = "force-dynamic";

export default async function EstimatesPage() {
  const { data: estimates, error } = await supabase
    .from("invoices")
    .select(
      "id, number, title, invoice_date, due_date, status, tax_rate, clients(name), invoice_line_items(qty, unit_price, discount_pct)"
    )
    .eq("document_type", "estimate")
    .order("invoice_date", { ascending: false })
    .order("created_at", { ascending: false });
  if (error) throw new Error(error.message);

  return (
    <div>
      <PageHeader title="Estimates" meta={"New estimates are made from a project's page."} />

      {estimates.length === 0 ? (
        <p className="text-slate-600">No estimates yet.</p>
      ) : (
        <Table>
          <Thead>
            <Th>#</Th>
            <Th>Title</Th>
            <Th>Client</Th>
            <Th>Date</Th>
            <Th>Good until</Th>
            <Th>Expected price</Th>
            <Th>Status</Th>
          </Thead>
          <tbody>
            {estimates.map((e) => {
              const totals = documentTotals({
                lines: e.invoice_line_items.map((l) => ({
                  qty: Number(l.qty),
                  unit_price: Number(l.unit_price),
                  discount_pct: Number(l.discount_pct),
                })),
                taxRate: Number(e.tax_rate),
              });
              return (
                <Tr key={e.id}>
                  <Td>
                    <Link href={`/estimates/${e.id}`} className={cn(tapLinkClasses, "font-semibold text-primary hover:underline")}>
                      {invoiceNumberLabel(e.number)}
                    </Link>
                  </Td>
                  <Td>{e.title ?? "—"}</Td>
                  <Td>{e.clients?.name ?? "—"}</Td>
                  <Td>{formatDate(e.invoice_date)}</Td>
                  <Td>{e.due_date ? formatDate(e.due_date) : "—"}</Td>
                  <Td className="tabular-nums">{formatMoney(totals.total)}</Td>
                  <Td>
                    <StatusBadge status={e.status} />
                  </Td>
                </Tr>
              );
            })}
          </tbody>
        </Table>
      )}
    </div>
  );
}
