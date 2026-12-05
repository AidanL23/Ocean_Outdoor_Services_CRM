import Link from "next/link";
import { supabase } from "@/lib/supabase/server";
import { PageHeader } from "@/components/ui/page-header";
import type { ClientStatus } from "@/lib/clients/status";
import { CLOSED_JOB_STATUSES } from "@/lib/jobs/status";
import type { InvoiceStatus } from "@/lib/invoices/status";

export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  const [{ count: activeJobs }, { count: activeClients }, { count: unpaidInvoices }] =
    await Promise.all([
      supabase
        .from("jobs")
        .select("id", { count: "exact", head: true })
        .not("status", "in", `(${CLOSED_JOB_STATUSES.join(",")})`),
      supabase
        .from("clients")
        .select("id", { count: "exact", head: true })
        .eq("status", "active" satisfies ClientStatus),
      supabase
        .from("invoices")
        .select("id", { count: "exact", head: true })
        .eq("document_type", "invoice")
        // Void and uncollectible invoices aren't counted.
        .eq("status", "unpaid" satisfies InvoiceStatus),
    ]);

  const stats = [
    { label: "Active projects", value: activeJobs ?? 0, href: "/projects" },
    { label: "Active clients", value: activeClients ?? 0, href: "/clients?status=active" },
    { label: "Unpaid invoices", value: unpaidInvoices ?? 0, href: "/invoices" },
  ];

  return (
    <div>
      <PageHeader title="Dashboard" />
      <div className="grid gap-4 sm:grid-cols-[repeat(auto-fit,minmax(220px,1fr))]">
        {stats.map((stat) => (
          <Link
            key={stat.label}
            href={stat.href}
            className="block rounded-xl border border-line bg-white px-5 py-4 transition-colors hover:border-primary"
          >
            <span className="block font-semibold text-slate-600">{stat.label}</span>
            <span className="block text-4xl font-bold text-primary">{stat.value}</span>
          </Link>
        ))}
      </div>
    </div>
  );
}
