import Link from "next/link";
import { PageHeader } from "@/components/ui/page-header";
import {
  Card,
  CardHeader,
  CardRows,
  EmptyCard,
  PlainRows,
  cardActionClasses,
  inkLinkClasses,
  tapLinkClasses,
} from "@/components/ui/card";
import { RowLink } from "@/components/ui/row-link";
import { ClientStatusBadge, StatusBadge, badgeClasses } from "@/components/ui/status-badge";
import { LastContactTag } from "@/components/last-contact";
import { PhoneLink } from "@/components/contact-links";
import { formatDate } from "@/lib/agreements/schedule";
import { loadDashboard } from "@/lib/dashboard/load";
import { lastVisitDay } from "@/lib/dashboard/summary";
import { formatMoney } from "@/lib/documents/totals";
import { invoiceNumberLabel } from "@/lib/invoices/format";
import { TONE } from "@/lib/badge-tones";
import { cn } from "@/lib/utils";

export const dynamic = "force-dynamic";

/** Rows a list shows before "and N more". */
const MAX_ROWS = 8;
const MAX_NOT_MARKED = 5;

const DAY: Intl.DateTimeFormatOptions = { weekday: "short", month: "short", day: "numeric" };
const count = (n: number, one: string) => `${n} ${one}${n === 1 ? "" : "s"}`;
// The counts under the title: grey, always underlined, so they read as links without the colour.
const metaLinkClasses = cn(
  tapLinkClasses,
  "text-slate-600 underline decoration-slate-400 underline-offset-[3px] hover:text-ink"
);

type Visit = Awaited<ReturnType<typeof loadDashboard>>["notMarked"][number];

/** A visit's row: the whole row opens its agreement, where it is marked done or skipped. */
function VisitRow({ visit, detail, ...rest }: { visit: Visit; detail?: string } & Partial<React.ComponentProps<typeof RowLink>>) {
  return (
    <li>
      <RowLink href={`/agreements/${visit.agreementId}`} title={visit.clientName} detail={detail ?? visit.what} chevron {...rest} />
    </li>
  );
}

export default async function DashboardPage() {
  const now = new Date();
  const { today, thresholds, activeClients, activeProjects, contact, unpaid, notMarked, days } = await loadDashboard(now);
  const todays = days.find((d) => d.date === today)?.visits ?? [];
  const comingUp = days.filter((d) => d.date !== today).flatMap((d) => d.visits);

  // The page's lead: what is on today.
  const todayPanel = (
    <section aria-labelledby="today-heading" className="rounded-xl border border-panel-edge bg-panel px-5 pb-1.5 pt-4">
      <h2 id="today-heading" className="mb-2.5 text-xl font-bold leading-snug">
        Today: {todays.length > 0 ? count(todays.length, "visit") : "no visits planned"}
      </h2>
      {todays.length > 0 && (
        <ul className="divide-y divide-panel-edge border-t border-panel-edge">
          {todays.map((v) => (
            <VisitRow key={v.id} visit={v} lead />
          ))}
        </ul>
      )}
    </section>
  );

  const notMarkedCard = notMarked.length > 0 && (
    <Card>
      <CardHeader title="Not marked yet" action={<span className={cn(badgeClasses, TONE.amber)}>{count(notMarked.length, "visit")}</span>} />
      <CardRows>
        {notMarked.slice(0, MAX_NOT_MARKED).map((v) => (
          <VisitRow key={v.id} visit={v} detail={`${formatDate(v.date, DAY)} · ${v.what}`} />
        ))}
      </CardRows>
      {notMarked.length > MAX_NOT_MARKED && (
        <p className="pb-1 text-slate-600">And {notMarked.length - MAX_NOT_MARKED} more.</p>
      )}
    </Card>
  );

  const comingUpSection = (
    <section>
      <CardHeader
        plain
        title="Coming up"
        action={<span className="text-slate-600">to {formatDate(lastVisitDay(today), DAY)}</span>}
      />
      {comingUp.length > 0 ? (
        <PlainRows>
          {comingUp.map((v) => (
            <VisitRow
              key={v.id}
              visit={v}
              before={
                <span className="flex w-11 shrink-0 flex-col leading-tight">
                  <span className="text-xs text-slate-600">{formatDate(v.date, { weekday: "short" })}</span>
                  <span className="text-lg font-bold">{formatDate(v.date, { day: "numeric" })}</span>
                </span>
              }
            />
          ))}
        </PlainRows>
      ) : (
        <p className="text-slate-600">No visits planned in the next 6 days.</p>
      )}
    </section>
  );

  const invoices =
    unpaid.list.length === 0 ? (
      <EmptyCard title="Unpaid invoices">None.</EmptyCard>
    ) : (
      <Card>
        <CardHeader
          title="Unpaid invoices"
          action={
            <Link href="/invoices" className={cardActionClasses}>
              All invoices
            </Link>
          }
        />
        <p className="mb-3">
          <span className="block text-[30px] font-bold leading-tight tabular-nums">{formatMoney(unpaid.due)}</span>
          {unpaid.overdue > 0 && (
            <span className="font-semibold text-red-900">{formatMoney(unpaid.overdue)} overdue</span>
          )}
        </p>
        <CardRows>
          {unpaid.list.slice(0, MAX_ROWS).map((i) => (
            <li key={i.id}>
              <RowLink
                href={`/invoices/${i.id}`}
                title={i.clientName}
                detail={`${invoiceNumberLabel(i.number)} · ${
                  i.paidInFull ? "Open it and mark it as paid" : i.due_date ? `Due ${formatDate(i.due_date)}` : "No due date"
                }`}
                aside={
                  i.paidInFull ? (
                    <span className={cn(badgeClasses, TONE.green)}>Paid in full</span>
                  ) : (
                    <>
                      <span className="font-bold tabular-nums">{formatMoney(i.amountDue)}</span>
                      <StatusBadge status={i.overdue ? "overdue" : "unpaid"} />
                    </>
                  )
                }
              />
            </li>
          ))}
        </CardRows>
        {unpaid.list.length > MAX_ROWS && (
          <p className="text-slate-600">And {unpaid.list.length - MAX_ROWS} more.</p>
        )}
      </Card>
    );

  const contacts = (
    <section>
      <CardHeader
        plain
        title="Due for contact"
        action={
          <Link href="/clients?sort=last_contact" className={cardActionClasses}>
            All clients
          </Link>
        }
      />
      {contact.length === 0 ? (
        <p className="text-slate-600">No one right now.</p>
      ) : (
        <>
          <PlainRows>
            {contact.slice(0, MAX_ROWS).map((c) => (
              <li key={c.id} className="flex items-center justify-between gap-3 py-0.5 md:py-2.5">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-x-2.5">
                    <Link href={`/clients/${c.id}`} className={cn(tapLinkClasses, inkLinkClasses)}>
                      {c.name}
                    </Link>
                    {c.status === "lead" && <ClientStatusBadge status={c.status} />}
                  </div>
                  {c.phone ? <PhoneLink phone={c.phone} icon /> : <span className="text-slate-600">No phone</span>}
                </div>
                <LastContactTag lastContactAt={c.lastContactAt} clientStatus={c.status} thresholds={thresholds} now={now} />
              </li>
            ))}
          </PlainRows>
          {contact.length > MAX_ROWS && <p className="text-slate-600">And {contact.length - MAX_ROWS} more.</p>}
        </>
      )}
    </section>
  );

  return (
    <div>
      <PageHeader
        title="Dashboard"
        meta={
          <>
            <span className="max-md:basis-full">{formatDate(today, { weekday: "long", month: "long", day: "numeric" })}</span>
            <Link href="/clients?status=active" className={metaLinkClasses}>
              {count(activeClients, "active client")}
            </Link>
            <Link href="/projects" className={metaLinkClasses}>
              {count(activeProjects, "active project")}
            </Link>
          </>
        }
      />
      <div className="grid items-start gap-6 lg:grid-cols-[6fr_5fr]">
        <div className="flex min-w-0 flex-col gap-5">
          {todayPanel}
          {notMarkedCard}
          {comingUpSection}
        </div>
        <div className="flex min-w-0 flex-col gap-5">
          {invoices}
          {contacts}
        </div>
      </div>
    </div>
  );
}
