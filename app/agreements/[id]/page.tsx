import Link from "next/link";
import { notFound } from "next/navigation";
import { Card, CardTitle } from "@/components/ui/card";
import { LinkButton } from "@/components/ui/button";
import { SubmitButton } from "@/components/ui/submit-button";
import { ConfirmButton } from "@/components/ui/confirm-button";
import { AgreementStatusBadge, StatusBadge } from "@/components/ui/status-badge";
import { SentDocuments } from "@/components/sent-documents";
import { plural } from "@/lib/utils";
import { createContract } from "@/app/contracts/actions";
import { Table, Thead, Th, Tr, Td } from "@/components/ui/table";
import { AgreementVisits } from "@/components/agreement-visits";
import { loadAgreement, loadBilling } from "@/lib/agreements/load";
import { BilledTag } from "./billed-tag";
import { intervalLabel } from "@/lib/agreements/constants";
import { agreementPriceLabel, formatMoney } from "@/lib/agreements/format";
import { formatDate, generateVisits, visitTotal } from "@/lib/agreements/schedule";
import { calendarDate } from "@/lib/contact/last-contact";
import { APP_TIME_ZONE } from "@/lib/time-zone";
import { supabase } from "@/lib/supabase/server";
import { getExtraServices } from "@/lib/settings";
import { canDeleteAgreement, groupVisitsAndExtras } from "@/lib/agreements/visits";
import { deleteAgreement, endAgreement, renewAgreement } from "../actions";
import { AddVisitOrExtra, ExtraLine, VisitItem } from "./visits";

export const dynamic = "force-dynamic";

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex justify-between gap-4 py-1">
      <dt className="text-gray-500">{label}</dt>
      <dd className="text-right text-gray-900">{children}</dd>
    </div>
  );
}

export default async function AgreementPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const loaded = await loadAgreement(id);
  if (!loaded) notFound();
  const { agreement: a, parts, visits, tasks, extras } = loaded;
  // Visits and extras are recorded once an agreement is active; a draft's are only planned.
  const recording = a.status !== "draft";

  const [{ data: renewals, error }, extraServices, contracts, contractPdfs, billing] = await Promise.all([
    supabase
      .from("service_agreements")
      .select("id, start_date, status")
      .eq("renewed_from_id", id)
      .order("start_date"),
    recording ? getExtraServices() : Promise.resolve([]),
    supabase
      .from("agreement_contracts")
      .select("id, version, status, created_at")
      .eq("agreement_id", id)
      .order("version", { ascending: false }),
    supabase
      .from("document_pdfs")
      .select("id, file_name, created_at, agreement_contracts!inner(agreement_id)")
      .eq("agreement_contracts.agreement_id", id)
      .order("created_at", { ascending: false }),
    loadBilling(id),
  ]);
  if (error) throw new Error(error.message);
  if (contracts.error) throw new Error(contracts.error.message);
  if (contractPdfs.error) throw new Error(contractPdfs.error.message);

  const total = visitTotal(visits);
  const today = calendarDate(new Date(), APP_TIME_ZONE);
  const pastEnd = a.status === "active" && a.end_date < today;
  const priceLabel = agreementPriceLabel({ ...a, partPrices: parts.map((p) => p.price_per_visit) });
  const billed = a.monthly_price !== null && a.billing_months !== null ? Number(a.monthly_price) * a.billing_months : null;
  const term = { startDate: a.start_date, endDate: a.end_date };
  const extraOptions = extraServices.filter((e) => e.active);
  const hasAcceptedContract = contracts.data.some((c) => c.status === "accepted");
  // A month on a finalised invoice (a draft's lines just come off with the agreement).
  const hasBilledMonth = [...billing.months.values()].some((b) => b.number !== null);
  const canDelete = canDeleteAgreement(visits, extras.length) && !hasAcceptedContract && !hasBilledMonth;
  // Dates the schedule gives; any other visit was added or moved by hand.
  const scheduled = new Set(
    generateVisits(
      parts.map((p) => ({
        startDate: p.start_date,
        endDate: p.end_date,
        intervalWeeks: p.interval_weeks,
        pricePerVisit: p.price_per_visit,
      }))
    ).map((v) => v.date)
  );
  const months = groupVisitsAndExtras(
    visits.map((v) => ({
      id: v.id,
      date: v.visit_date,
      status: v.status,
      notes: v.notes,
      price: v.price,
      added: parts.length > 0 && !scheduled.has(v.visit_date),
      billed: billing.visits.get(v.id),
    })),
    extras.map((e) => ({
      id: e.id,
      visitId: e.visit_id,
      date: e.extra_date,
      description: e.description,
      price: e.price,
      notes: e.notes,
      billed: billing.extras.get(e.id),
    })),
    [...billing.months.keys()]
  );

  return (
    <div>
      <Link href={`/clients/${a.client_id}`} className="text-sm text-gray-500 hover:underline">
        ← {a.clients?.name}
      </Link>
      <div className="mb-6 mt-1 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-gray-900">{a.service_types?.name} agreement</h1>
          <div className="mt-1 flex flex-wrap items-center gap-2 text-sm text-gray-500">
            <AgreementStatusBadge status={a.status} />
            <span>{priceLabel}</span>
            <span>
              · {formatDate(a.start_date)} – {formatDate(a.end_date)}
            </span>
            {a.properties && <span>· {a.properties.address}</span>}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <LinkButton href={`/agreements/${id}/edit`} variant="secondary">
            Edit
          </LinkButton>
          {renewals.length > 0 ? (
            <LinkButton
              href={renewals[0].status === "draft" ? `/agreements/${renewals[0].id}/edit` : `/agreements/${renewals[0].id}`}
              variant="secondary"
            >
              Open renewal
            </LinkButton>
          ) : (
            a.status !== "draft" && (
              <form action={renewAgreement.bind(null, id)}>
                <SubmitButton variant="secondary" pendingLabel="Renewing…">
                  Renew
                </SubmitButton>
              </form>
            )
          )}
          {a.status === "active" && (
            <ConfirmButton
              action={endAgreement.bind(null, id)}
              label="End"
              question="End this agreement? It stays on record as Ended."
              confirmLabel="End agreement"
            />
          )}
        </div>
      </div>

      {pastEnd && (
        <p className="mb-6 rounded-md border border-amber-200 bg-amber-50 px-4 py-2 text-sm text-amber-900">
          This agreement&apos;s end date has passed. Renew it for the next season, or end it.
        </p>
      )}
      {a.status === "draft" && (
        <p className="mb-6 rounded-md border border-amber-200 bg-amber-50 px-4 py-2 text-sm text-amber-900">
          Draft: not shown on the clients list yet. Edit it and choose Activate when it&apos;s agreed.
        </p>
      )}

      <div className="grid gap-6 md:grid-cols-2">
        <Card>
          <CardTitle>Price</CardTitle>
          <dl className="text-sm">
            {a.billing_type === "flat_monthly" ? (
              <>
                <Row label="Monthly price">{priceLabel}</Row>
                <Row label="Billing months">{a.billing_months}</Row>
                <Row label="Visits">{visits.length}</Row>
                <Row label="Total of visits">{formatMoney(total)}</Row>
                {billed !== null && billed !== total && (
                  <Row label="Billed over the term">{formatMoney(billed)}</Row>
                )}
              </>
            ) : parts.length === 0 ? (
              <>
                <Row label="Billing">Per visit, on call</Row>
                <Row label="Price per visit">
                  {a.price_per_visit === null ? "—" : formatMoney(Number(a.price_per_visit))}
                </Row>
              </>
            ) : (
              <>
                <Row label="Billing">Per visit</Row>
                <Row label="Price">{priceLabel}</Row>
                <Row label="Visits">{visits.length}</Row>
                <Row label="Total of visits">{formatMoney(total)}</Row>
              </>
            )}
          </dl>
          {a.renewed_from_id && (
            <p className="mt-3 text-sm text-gray-500">
              Renewed from{" "}
              <Link href={`/agreements/${a.renewed_from_id}`} className="text-emerald-700 hover:underline">
                the previous agreement
              </Link>
              .
            </p>
          )}
          {renewals.map((r) => (
            <p key={r.id} className="mt-3 text-sm text-gray-500">
              Renewed as{" "}
              <Link href={`/agreements/${r.id}`} className="text-emerald-700 hover:underline">
                the agreement from {formatDate(r.start_date)}
              </Link>{" "}
              ({r.status}).
            </p>
          ))}
        </Card>

        <Card>
          <CardTitle>What&apos;s included</CardTitle>
          <dl className="text-sm">
            <Row label="Tasks">{tasks.length > 0 ? tasks.map((t) => t.name).join(", ") : "—"}</Row>
            <Row label="Service areas">
              <span className="whitespace-pre-line">{a.service_areas ?? "—"}</span>
            </Row>
            <Row label="Notes">
              <span className="whitespace-pre-line">{a.notes ?? "—"}</span>
            </Row>
          </dl>
        </Card>

        <Card className="md:col-span-2">
          <div className="mb-3 flex items-center justify-between gap-3">
            <CardTitle className="mb-0">Contracts</CardTitle>
            <form action={createContract.bind(null, id)}>
              <SubmitButton variant="secondary" pendingLabel="Creating…">
                New contract
              </SubmitButton>
            </form>
          </div>
          {contracts.data.length > 0 ? (
            <ul className="mb-4 space-y-2">
              {contracts.data.map((c) => (
                <li key={c.id} className="flex items-center gap-3 text-sm">
                  <Link href={`/contracts/${c.id}`} className="font-medium text-emerald-700 hover:underline">
                    Contract V{c.version}
                  </Link>
                  <StatusBadge status={c.status} />
                  <span className="text-gray-500">
                    made {formatDate(calendarDate(new Date(c.created_at), APP_TIME_ZONE))}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mb-4 text-sm text-gray-500">
              None yet. &quot;New contract&quot; makes one from this agreement, with the standard wording from
              settings. Accepting it activates a draft agreement.
            </p>
          )}
          {contractPdfs.data.length > 0 && (
            <>
              <h3 className="mb-2 text-sm font-medium text-gray-900">Saved PDFs (as sent)</h3>
              <SentDocuments files={contractPdfs.data} />
            </>
          )}
        </Card>

        {parts.length > 0 && (
          <Card className="md:col-span-2">
            <CardTitle>Schedule</CardTitle>
            <Table>
              <Thead>
                <Th>From</Th>
                <Th>To</Th>
                <Th>How often</Th>
                <Th>Price per visit</Th>
                <Th>Visits</Th>
              </Thead>
              <tbody>
                {parts.map((p) => (
                  <Tr key={p.id}>
                    <Td>{formatDate(p.start_date, { weekday: "short", month: "short", day: "numeric", year: "numeric" })}</Td>
                    <Td>{formatDate(p.end_date)}</Td>
                    <Td>{intervalLabel(p.interval_weeks)}</Td>
                    <Td>{formatMoney(p.price_per_visit)}</Td>
                    <Td>{visits.filter((v) => v.schedule_part_id === p.id).length}</Td>
                  </Tr>
                ))}
              </tbody>
            </Table>
          </Card>
        )}

        {recording ? (
          <Card className="md:col-span-2">
            <CardTitle>Visits and extras</CardTitle>
            {months.length === 0 && <p className="text-sm text-gray-500">No visits yet.</p>}
            <div className="space-y-5">
              {months.map((m) => {
                const visitIds = new Set(m.visits.map((v) => v.id));
                const otherExtras = m.extras.filter((e) => !e.visitId || !visitIds.has(e.visitId));
                const summary = [
                  m.visits.length > 0 && `${m.visits.length} ${m.visits.length === 1 ? "visit" : "visits"}`,
                  m.done > 0 && `${m.done} done`,
                  m.skipped > 0 && `${m.skipped} skipped`,
                  m.extras.length > 0 && `extras ${formatMoney(m.extrasTotal)}`,
                ].filter(Boolean);
                return (
                  <section key={m.month}>
                    <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-gray-200 pb-1 text-sm">
                      <h3 className="font-medium text-gray-900">{m.label}</h3>
                      <span className="tabular-nums text-gray-500">
                        {summary.join(" · ")}
                        {billing.months.has(m.month) && (
                          <>
                            {" · monthly charge "}
                            <BilledTag billed={billing.months.get(m.month)!} />
                          </>
                        )}
                      </span>
                    </div>
                    <ul>
                      {m.visits.map((v) => (
                        <VisitItem
                          key={v.id}
                          agreementId={id}
                          visit={v}
                          extras={m.extras.filter((e) => e.visitId === v.id)}
                          term={term}
                          today={today}
                          options={extraOptions}
                          showPrice={a.billing_type === "per_visit"}
                        />
                      ))}
                    </ul>
                    {otherExtras.length > 0 && (
                      <ul className="mt-1">
                        {otherExtras.map((e) => (
                          <ExtraLine key={e.id} extra={e} showDate />
                        ))}
                      </ul>
                    )}
                  </section>
                );
              })}
            </div>
            <AddVisitOrExtra
              agreementId={id}
              term={term}
              options={extraOptions}
              flatMonthly={a.billing_type === "flat_monthly"}
            />
          </Card>
        ) : (
          parts.length > 0 && (
            <Card className="md:col-span-2">
              <CardTitle>Visits</CardTitle>
              <AgreementVisits
                visits={visits.map((v) => ({
                  date: v.visit_date,
                  price: v.price,
                  added: v.schedule_part_id === null,
                }))}
              />
            </Card>
          )
        )}

        <Card className="md:col-span-2">
          <CardTitle>Delete agreement</CardTitle>
          {canDelete ? (
            <ConfirmButton
              action={deleteAgreement.bind(null, id)}
              label="Delete agreement"
              question={`Delete this agreement with its schedule and visits${
                contracts.data.length > 0 ? `, and its ${plural(contracts.data.length, "contract")} with their saved PDFs` : ""
              }? This can't be undone.`}
              confirmLabel="Delete agreement"
            />
          ) : (
            <p className="text-sm text-gray-600">
              {hasAcceptedContract
                ? "This agreement has an accepted contract, so it can't be deleted."
                : canDeleteAgreement(visits, extras.length)
                  ? "This agreement has a monthly charge on a finalised invoice, so it can't be deleted."
                  : "This agreement has visits marked done or extras logged, so it can't be deleted."}{" "}
              {a.status === "active"
                ? "End it instead."
                : a.status === "draft"
                  ? "Activate it from its edit page when it's agreed."
                  : "It stays on record."}
            </p>
          )}
        </Card>
      </div>
    </div>
  );
}
