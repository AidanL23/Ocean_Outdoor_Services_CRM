import Link from "next/link";
import { supabase } from "@/lib/supabase/server";
import { Table, Thead, Th, Tr, Td } from "@/components/ui/table";
import { StatusBadge } from "@/components/ui/status-badge";
import { LinkButton } from "@/components/ui/button";
import { invoiceNumberLabel } from "@/lib/invoices/format";
import { Card, CardTitle } from "@/components/ui/card";
import { previousMonth } from "@/lib/invoices/maintenance";
import { monthKey } from "@/lib/agreements/schedule";
import { calendarDate } from "@/lib/contact/last-contact";
import { APP_TIME_ZONE } from "@/lib/time-zone";
import { DraftMaintenanceForm } from "./draft-maintenance-form";

export const dynamic = "force-dynamic";

export default async function InvoicesPage() {
  const { data: invoices, error } = await supabase
    .from("invoices")
    .select("id, number, invoice_date, status, clients(name)")
    .eq("document_type", "invoice")
    .order("invoice_number", { ascending: false });

  if (error) throw new Error(error.message);
  const today = calendarDate(new Date(), APP_TIME_ZONE);

  return (
    <div>
      <div className="mb-6 flex items-center justify-between">
        <h1 className="text-xl font-semibold text-gray-900">Invoices</h1>
        <LinkButton href="/invoices/new">New Invoice</LinkButton>
      </div>

      <Card className="mb-6">
        <CardTitle>Monthly maintenance invoices</CardTitle>
        <p className="mb-3 text-sm text-gray-500">
          Makes a draft for each client with something unbilled that month: monthly charges, per-visit visits marked
          done and extras. A draft gets its number when you finalise it.
        </p>
        <DraftMaintenanceForm defaultMonth={previousMonth(today)} maxMonth={monthKey(today)} />
      </Card>

      {invoices.length === 0 ? (
        <p className="text-sm text-gray-500">No invoices yet.</p>
      ) : (
        <Table>
          <Thead>
            <Th>#</Th>
            <Th>Client</Th>
            <Th>Date</Th>
            <Th>Status</Th>
          </Thead>
          <tbody>
            {invoices.map((inv) => (
              <Tr key={inv.id}>
                <Td>
                  <Link
                    href={`/invoices/${inv.id}`}
                    className="font-medium text-emerald-700 hover:underline"
                  >
                    {invoiceNumberLabel(inv.number)}
                  </Link>
                </Td>
                <Td>{inv.clients?.name ?? "—"}</Td>
                <Td>{inv.invoice_date}</Td>
                <Td>
                  <StatusBadge status={inv.status} />
                </Td>
              </Tr>
            ))}
          </tbody>
        </Table>
      )}
    </div>
  );
}
