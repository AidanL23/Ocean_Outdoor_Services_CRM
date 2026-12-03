import { supabase } from "@/lib/supabase/server";
import { Card } from "@/components/ui/card";
import { getCompanySettings } from "@/lib/settings";
import { addDays } from "@/lib/agreements/schedule";
import { calendarDate } from "@/lib/contact/last-contact";
import { APP_TIME_ZONE } from "@/lib/time-zone";
import { NewInvoiceForm } from "./new-invoice-form";

export const dynamic = "force-dynamic";

export default async function NewInvoicePage({
  searchParams,
}: {
  searchParams: Promise<{ client_id?: string; job_id?: string }>;
}) {
  const { client_id: preselectedClientId, job_id: preselectedJobId } = await searchParams;

  const [{ data: clients, error: clientsError }, { data: projects, error: projectsError }, settings] =
    await Promise.all([
      supabase.from("clients").select("id, name").order("name"),
      supabase.from("jobs").select("id, title, client_id, project_number").order("project_number", { ascending: false }),
      getCompanySettings(),
    ]);
  if (clientsError) throw new Error(clientsError.message);
  if (projectsError) throw new Error(projectsError.message);

  // Today in the business's time zone; due the set number of days later (settings).
  const today = calendarDate(new Date(), APP_TIME_ZONE);

  return (
    <div className="max-w-lg">
      <h1 className="mb-6 text-xl font-semibold text-gray-900">New Invoice</h1>
      <Card>
        <NewInvoiceForm
          clients={clients}
          projects={projects}
          defaults={{
            client_id: preselectedClientId ?? "",
            job_id: preselectedJobId ?? "",
            invoice_date: today,
            due_date: addDays(today, settings.invoice_due_days),
            due_days: settings.invoice_due_days,
            tax_rate: settings.default_tax_rate,
            message: settings.invoice_message,
          }}
        />
      </Card>
    </div>
  );
}
