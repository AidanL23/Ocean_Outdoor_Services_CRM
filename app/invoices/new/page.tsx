import { PageHeader, BackLink } from "@/components/ui/page-header";
import { supabase } from "@/lib/supabase/server";
import { Card } from "@/components/ui/card";
import { NewInvoiceForm } from "./new-invoice-form";

export const dynamic = "force-dynamic";

export default async function NewInvoicePage({
  searchParams,
}: {
  searchParams: Promise<{ client_id?: string; job_id?: string }>;
}) {
  const { client_id: preselectedClientId, job_id: preselectedJobId } = await searchParams;

  const [{ data: clients, error: clientsError }, { data: projects, error: projectsError }] = await Promise.all([
    supabase.from("clients").select("id, name").order("name"),
    supabase.from("jobs").select("id, title, client_id, project_number").order("project_number", { ascending: false }),
  ]);
  if (clientsError) throw new Error(clientsError.message);
  if (projectsError) throw new Error(projectsError.message);

  return (
    <div className="max-w-lg">
      <PageHeader back={<BackLink href="/invoices">Invoices</BackLink>} title="New invoice" />
      <Card>
        <NewInvoiceForm
          clients={clients}
          projects={projects}
          defaults={{ client_id: preselectedClientId ?? "", job_id: preselectedJobId ?? "" }}
        />
      </Card>
    </div>
  );
}
