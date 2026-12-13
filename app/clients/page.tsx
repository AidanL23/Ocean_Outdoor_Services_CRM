import Link from "next/link";
import { supabase } from "@/lib/supabase/server";
import { Table, Thead, Th, Tr, Td } from "@/components/ui/table";
import { ClientStatusBadge } from "@/components/ui/status-badge";
import { LinkButton } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { LastContactCell, LastContactTag } from "@/components/last-contact";
import { PhoneLink, EmailLink } from "@/components/contact-links";
import { CLIENT_STATUSES, isClientStatus } from "@/lib/clients/status";
import { searchClients } from "@/lib/clients/load";
import { clientsHref, type ClientsView } from "@/lib/clients/search";
import {
  calendarDate,
  parseClientSort,
  sortByLastContact,
  type ClientSort,
} from "@/lib/contact/last-contact";
import { getContactThresholds, getServiceTypes } from "@/lib/settings";
import { APP_TIME_ZONE } from "@/lib/time-zone";
import { agreementPriceLabel, agreementsSummary, currentPerType } from "@/lib/agreements/format";
import type { AgreementStatus } from "@/lib/agreements/constants";
import { cn } from "@/lib/utils";
import { ClientFilters } from "./client-filters";

export const dynamic = "force-dynamic";

export default async function ClientsPage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const { q: qParam, status: statusParam, sort: sortParam, type: typeParam } = await searchParams;
  const q = typeof qParam === "string" ? qParam.trim() : "";
  const activeFilter = isClientStatus(statusParam) ? statusParam : null;
  const sort = parseClientSort(sortParam);

  // The list is small, so counts, filtering and sorting are done in memory.
  const [
    foundClients,
    { data: lastContacts, error: lcError },
    { data: agreements, error: agError },
    thresholds,
    serviceTypes,
  ] = await Promise.all([
    searchClients(q),
    supabase.from("client_last_contact").select("client_id, last_contact_at"),
    supabase
      .from("service_agreements")
      .select(
        "client_id, service_type_id, billing_type, start_date, end_date, monthly_price, price_per_visit, service_types(name, sort_order), agreement_schedule_parts(price_per_visit)"
      )
      .eq("status", "active" satisfies AgreementStatus),
    getContactThresholds(),
    getServiceTypes(),
  ]);

  if (lcError) throw new Error(lcError.message);
  if (agError) throw new Error(agError.message);

  // Active agreements per client for the Agreement column: the current one of each
  // service type (not also next year's activated renewal), in service-type order.
  type ListedAgreement = {
    typeId: string;
    typeName: string;
    order: number;
    label: string;
    start_date: string;
    end_date: string;
  };
  const activeByClient = new Map<string, ListedAgreement[]>();
  for (const a of agreements) {
    const list = activeByClient.get(a.client_id) ?? [];
    list.push({
      typeId: a.service_type_id,
      typeName: a.service_types?.name ?? "",
      order: a.service_types?.sort_order ?? 0,
      label: agreementPriceLabel({
        ...a,
        partPrices: a.agreement_schedule_parts.map((p) => Number(p.price_per_visit)),
      }),
      start_date: a.start_date,
      end_date: a.end_date,
    });
    activeByClient.set(a.client_id, list);
  }
  const today = calendarDate(new Date(), APP_TIME_ZONE);
  const agreementsByClient = new Map(
    [...activeByClient].map(([clientId, list]) => [
      clientId,
      currentPerType(list, today).sort((x, y) => x.order - y.order),
    ])
  );

  // Filter by service type: clients with an active agreement of that type.
  const typeFilter = serviceTypes.find((t) => t.id === typeParam) ?? null;
  const typeId = typeFilter?.id ?? null;
  const allClients = typeId
    ? foundClients.filter((c) => agreementsByClient.get(c.id)?.some((a) => a.typeId === typeId))
    : foundClients;
  const typeCounts = new Map<string, number>();
  for (const list of agreementsByClient.values()) {
    for (const id of new Set(list.map((a) => a.typeId))) typeCounts.set(id, (typeCounts.get(id) ?? 0) + 1);
  }
  const typeOptions = serviceTypes
    .filter((t) => t.active || t.id === typeId)
    .map((t) => ({ value: t.id, label: `${t.name} (${typeCounts.get(t.id) ?? 0})` }));

  // Every link keeps the rest of the view: the search, filters and sort.
  const view: ClientsView = { q, status: activeFilter, type: typeId, sort };

  const lastContactById = new Map(lastContacts.map((r) => [r.client_id, r.last_contact_at]));
  const now = new Date();

  const counts = new Map<string, number>();
  for (const c of allClients) {
    counts.set(c.status, (counts.get(c.status) ?? 0) + 1);
  }

  const clients = sortByLastContact(
    (activeFilter ? allClients.filter((c) => c.status === activeFilter) : allClients).map(
      (c) => ({ ...c, lastContactAt: lastContactById.get(c.id) ?? null })
    ),
    sort
  );

  const nextContactSort: ClientSort = sort === "last_contact" ? "-last_contact" : "last_contact";
  const contactSortArrow = sort === "last_contact" ? " ↓" : sort === "-last_contact" ? " ↑" : "";

  const filters = [
    { value: null, label: "All", count: allClients.length },
    ...CLIENT_STATUSES.map((s) => ({
      value: s.value,
      label: s.label,
      count: counts.get(s.value) ?? 0,
    })),
  ];

  const activeLabel = CLIENT_STATUSES.find((s) => s.value === activeFilter)?.label;
  const emptyText = `No ${activeLabel ? `“${activeLabel}” ` : ""}clients${
    typeFilter ? ` with an active ${typeFilter.name} agreement` : ""
  }${q ? ` match “${q}”` : ""}`;

  return (
    <div>
      <PageHeader title="Clients" actions={<LinkButton href="/clients/new">New client</LinkButton>} />

      <ClientFilters view={view} typeOptions={typeOptions} />

      <nav aria-label="Filter by status" className="mb-4 flex flex-wrap gap-2">
        {filters.map((f) => {
          const selected = f.value === activeFilter;
          return (
            <Link
              key={f.label}
              href={clientsHref({ ...view, status: f.value })}
              aria-current={selected ? "page" : undefined}
              className={cn(
                "inline-flex min-h-11 items-center gap-1.5 rounded-full border px-3.5 font-semibold transition-colors",
                selected
                  ? "border-primary bg-primary text-white"
                  : "border-slate-400 bg-white text-slate-800 hover:bg-slate-50"
              )}
            >
              {f.label}
              <span className="font-medium tabular-nums">{f.count}</span>
            </Link>
          );
        })}
      </nav>

      {/* Always there, so a screen reader hears it change as you type. */}
      <p role="status" className={q && clients.length > 0 ? "mb-3 text-slate-600" : "sr-only"}>
        {q && `${clients.length === 1 ? "1 client matches" : `${clients.length} clients match`} “${q}”.`}
      </p>

      {clients.length === 0 ? (
        q ? (
          <Card className="flex flex-col items-start gap-2">
            <h2 className="text-base font-semibold text-slate-900 [overflow-wrap:anywhere]">{emptyText}.</h2>
            <p className="text-slate-600">Search looks at names, phone numbers, emails and property addresses.</p>
            <LinkButton href={clientsHref({ ...view, q: "" })} variant="secondary">
              Clear search
            </LinkButton>
          </Card>
        ) : (
          <p className="text-slate-600">{activeLabel || typeFilter ? `${emptyText}.` : "No clients yet."}</p>
        )
      ) : (
        <>
        {/* Phones get cards, with the table's two sorts above them. */}
        <nav aria-label="Sort" className="mb-2 flex items-center gap-4 md:hidden">
          <span className="text-slate-600">Sort:</span>
          <Link
            href={clientsHref({ ...view, sort: "name" })}
            aria-current={sort === "name" ? "true" : undefined}
            className={cn("inline-flex min-h-11 items-center text-primary", sort === "name" && "font-semibold")}
          >
            Name{sort === "name" ? " ↓" : ""}
          </Link>
          <Link
            href={clientsHref({ ...view, sort: nextContactSort })}
            aria-current={sort !== "name" ? "true" : undefined}
            className={cn("inline-flex min-h-11 items-center text-primary", sort !== "name" && "font-semibold")}
          >
            Last contact{contactSortArrow}
          </Link>
        </nav>
        <ul className="space-y-2.5 md:hidden">
          {clients.map((client) => (
            <li key={client.id} className="rounded-xl border border-line bg-white px-3.5 py-2">
              <div className="flex items-center justify-between gap-2">
                <Link
                  href={`/clients/${client.id}`}
                  className="inline-flex min-h-11 min-w-0 items-center text-[15px] font-bold text-primary"
                >
                  {client.name}
                </Link>
                <ClientStatusBadge status={client.status} />
              </div>
              {client.matchedAddress && <div className="text-slate-600">{client.matchedAddress}</div>}
              {agreementsByClient.has(client.id) && (
                <div>{agreementsSummary(agreementsByClient.get(client.id)!)}</div>
              )}
              <div className="flex items-center justify-between gap-2">
                <span>{client.phone ? <PhoneLink phone={client.phone} /> : "No phone"}</span>
                <LastContactTag
                  lastContactAt={client.lastContactAt}
                  clientStatus={client.status}
                  thresholds={thresholds}
                  now={now}
                />
              </div>
              {client.email && (
                <div className="[overflow-wrap:anywhere]">
                  <EmailLink email={client.email} />
                </div>
              )}
            </li>
          ))}
        </ul>
        <div className="hidden md:block">
        <Table>
          <Thead>
            <Th aria-sort={sort === "name" ? "ascending" : undefined}>
              <Link href={clientsHref({ ...view, sort: "name" })} className="text-primary hover:underline">
                Name{sort === "name" ? " ↓" : ""}
              </Link>
            </Th>
            <Th>Phone</Th>
            <Th>Email</Th>
            <Th>Status</Th>
            <Th>Agreement</Th>
            <Th
              aria-sort={
                sort === "name" ? undefined : sort === "last_contact" ? "ascending" : "descending"
              }
            >
              <Link
                href={clientsHref({ ...view, sort: nextContactSort })}
                className="whitespace-nowrap text-primary hover:underline"
                title={
                  nextContactSort === "last_contact"
                    ? "Sort: longest since contact first"
                    : "Sort: most recent contact first"
                }
              >
                Last contact{contactSortArrow}
              </Link>
            </Th>
          </Thead>
          <tbody>
            {clients.map((client) => (
              <Tr key={client.id}>
                <Td className="whitespace-nowrap">
                  <Link
                    href={`/clients/${client.id}`}
                    className="font-semibold text-primary hover:underline"
                  >
                    {client.name}
                  </Link>
                  {client.matchedAddress && (
                    <div className="max-w-64 whitespace-normal text-[13px] text-slate-600">{client.matchedAddress}</div>
                  )}
                </Td>
                <Td className="whitespace-nowrap">{client.phone ? <PhoneLink phone={client.phone} /> : "—"}</Td>
                <Td className="whitespace-nowrap">{client.email ? <EmailLink email={client.email} /> : "—"}</Td>
                <Td>
                  <ClientStatusBadge status={client.status} />
                </Td>
                <Td>
                  {agreementsByClient.has(client.id)
                    ? agreementsSummary(agreementsByClient.get(client.id)!)
                    : "—"}
                </Td>
                <LastContactCell
                  lastContactAt={client.lastContactAt}
                  clientStatus={client.status}
                  thresholds={thresholds}
                  now={now}
                />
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
