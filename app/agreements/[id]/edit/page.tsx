import { PageHeader, BackLink } from "@/components/ui/page-header";
import Link from "next/link";
import { notFound } from "next/navigation";
import { supabase } from "@/lib/supabase/server";
import { getServiceTasks, getServiceTypes } from "@/lib/settings";
import { calendarDate } from "@/lib/contact/last-contact";
import { APP_TIME_ZONE } from "@/lib/time-zone";
import { agreedPrice, agreementToInput } from "@/lib/agreements/input";
import { isAgreementStatus, isVisitStatus } from "@/lib/agreements/constants";
import { loadAgreement } from "@/lib/agreements/load";
import { AgreementForm } from "../../agreement-form";

export const dynamic = "force-dynamic";

export default async function EditAgreementPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const loaded = await loadAgreement(id);
  if (!loaded) notFound();
  const { agreement, parts, visits, tasks: included, extras } = loaded;

  const [{ data: properties, error }, serviceTypes, tasks] = await Promise.all([
    supabase.from("properties").select("id, address").eq("client_id", agreement.client_id).order("created_at"),
    getServiceTypes(),
    getServiceTasks(),
  ]);
  if (error) throw new Error(error.message);

  const initial = agreementToInput(
    agreement,
    parts,
    visits.map((v) => v.visit_date),
    included.map((t) => t.id)
  );

  return (
    <div className="max-w-[900px]">
      <PageHeader
        back={
          <BackLink href={`/agreements/${id}`}>
            {agreement.service_types?.name ?? "Agreement"} · {agreement.clients?.name}
          </BackLink>
        }
        title="Edit service agreement"
      />
      {agreement.status === "draft" && agreement.renewed_from_id && (
        <p className="mb-4 rounded-lg border border-amber-500 bg-amber-50 px-4 py-3 text-amber-900">
          Renewal of{" "}
          <Link href={`/agreements/${agreement.renewed_from_id}`} className="underline">
            last year&apos;s agreement
          </Link>
          : every date moved to the same date next year, so visits may now fall on a different
          weekday. Check the day shown under each schedule part, and change its start date if the
          client should keep the same day.
        </p>
      )}
      <AgreementForm
        clientId={agreement.client_id}
        agreementId={id}
        status={isAgreementStatus(agreement.status) ? agreement.status : "draft"}
        initial={initial}
        properties={properties}
        serviceTypes={serviceTypes}
        tasks={tasks}
        today={calendarDate(new Date(), APP_TIME_ZONE)}
        cancelHref={`/agreements/${id}`}
        agreed={agreedPrice(agreement)}
        recorded={visits.flatMap((v) =>
          isVisitStatus(v.status) && v.status !== "planned"
            ? [{ date: v.visit_date, price: v.price, status: v.status }]
            : []
        )}
        extras={extras.map((e) => ({ date: e.extra_date, description: e.description }))}
        attached={visits.flatMap((v) => {
          const count = extras.filter((e) => e.visit_id === v.id).length;
          return v.status === "planned" && (v.notes || count > 0)
            ? [{ date: v.visit_date, notes: v.notes, extras: count }]
            : [];
        })}
      />
    </div>
  );
}
