import Link from "next/link";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardHeader, CardRow, CardRows, EmptyCard, cardActionClasses, tapLinkClasses } from "@/components/ui/card";
import { LinkButton } from "@/components/ui/button";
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
const rowLinkClasses = cn(tapLinkClasses, "font-semibold text-primary hover:underline");

function DayHeading({ children }: { children: React.ReactNode }) {
  return <h3 className="mb-1 mt-3 text-xs font-bold uppercase tracking-wide text-slate-600">{children}</h3>;
}

type Visit = Awaited<ReturnType<typeof loadDashboard>>["notMarked"][number];

function VisitRows({ visits, showDate = false }: { visits: Visit[]; showDate?: boolean }) {
  return (
    <CardRows>
      {visits.map((v) => (
        <CardRow key={v.id} className="flex-wrap items-center">
          <div className="min-w-0 flex-[1_1_14rem]">
            <Link href={`/clients/${v.clientId}`} className={rowLinkClasses}>
              {v.clientName}
            </Link>
            <div className="text-slate-600">
              {showDate && `${formatDate(v.date, DAY)} · `}
              {v.what}
            </div>
          </div>
          {/* Visits are marked done or skipped there. */}
          <LinkButton href={`/agreements/${v.agreementId}`} variant="secondary">
            Open agreement
          </LinkButton>
        </CardRow>
      ))}
    </CardRows>
  );
}

export default async function DashboardPage() {
  const now = new Date();
  const { today, thresholds, activeClients, activeProjects, contact, unpaid, notMarked, days } = await loadDashboard(now);

  const visits = (
    <Card>
      <CardHeader
        title="Next visits"
        action={
          <span className="text-slate-600">
            Today to {formatDate(lastVisitDay(today), DAY)}
          </span>
        }
      />
      {notMarked.length > 0 && (
        <>
          <DayHeading>Not marked yet</DayHeading>
          <VisitRows visits={notMarked.slice(0, MAX_NOT_MARKED)} showDate />
          <p className="pb-1 text-slate-600">
            {notMarked.length > MAX_NOT_MARKED && `And ${notMarked.length - MAX_NOT_MARKED} more. `}
            Mark past visits done or skipped on the agreement.
          </p>
        </>
      )}
      {days.map((d) => (
        <div key={d.date}>
          <DayHeading>
            {d.date === today && "Today · "}
            {formatDate(d.date, DAY)}
          </DayHeading>
          <VisitRows visits={d.visits} />
        </div>
      ))}
      {days.length === 0 && <p className="mt-3 text-slate-600">No visits planned in the next 7 days.</p>}
    </Card>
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
        <p className="mb-2 tabular-nums">
          <span className="text-xl font-bold">{formatMoney(unpaid.due)}</span>{" "}
          <span className="text-slate-600">due</span>
          {unpaid.overdue > 0 && (
            <>
              <span className="text-slate-600">, </span>
              <span className="font-bold text-red-900">{formatMoney(unpaid.overdue)} overdue</span>
            </>
          )}
        </p>
        <CardRows>
          {unpaid.list.slice(0, MAX_ROWS).map((i) => (
            <CardRow key={i.id}>
              <div className="min-w-0">
                <Link href={`/invoices/${i.id}`} className={rowLinkClasses}>
                  {invoiceNumberLabel(i.number)}
                </Link>{" "}
                {i.clientName}
                <div className="text-slate-600">
                  {i.paidInFull ? "Open it and mark it as paid" : i.due_date ? `Due ${formatDate(i.due_date)}` : "No due date"}
                </div>
              </div>
              <div className="shrink-0 text-right">
                {i.paidInFull ? (
                  <span className={cn(badgeClasses, TONE.green)}>Paid in full</span>
                ) : (
                  <>
                    <div className="font-bold tabular-nums">{formatMoney(i.amountDue)}</div>
                    <StatusBadge status={i.overdue ? "overdue" : "unpaid"} />
                  </>
                )}
              </div>
            </CardRow>
          ))}
        </CardRows>
        {unpaid.list.length > MAX_ROWS && (
          <p className="text-slate-600">And {unpaid.list.length - MAX_ROWS} more.</p>
        )}
      </Card>
    );

  const contacts =
    contact.length === 0 ? (
      <EmptyCard title="Due for contact">No one right now.</EmptyCard>
    ) : (
      <Card>
        <CardHeader
          title="Due for contact"
          action={
            <Link href="/clients?sort=last_contact" className={cardActionClasses}>
              All clients
            </Link>
          }
        />
        <CardRows>
          {contact.slice(0, MAX_ROWS).map((c) => (
            <CardRow key={c.id}>
              <div className="min-w-0">
                <Link href={`/clients/${c.id}`} className={rowLinkClasses}>
                  {c.name}
                </Link>{" "}
                {c.status === "lead" && <ClientStatusBadge status={c.status} />}
                <div>{c.phone ? <PhoneLink phone={c.phone} /> : <span className="text-slate-600">No phone</span>}</div>
              </div>
              <LastContactTag lastContactAt={c.lastContactAt} clientStatus={c.status} thresholds={thresholds} now={now} />
            </CardRow>
          ))}
        </CardRows>
        {contact.length > MAX_ROWS && <p className="text-slate-600">And {contact.length - MAX_ROWS} more.</p>}
      </Card>
    );

  return (
    <div>
      <PageHeader
        title="Dashboard"
        meta={
          <span>
            {formatDate(today, { weekday: "long", month: "long", day: "numeric" })}
            {" · "}
            <Link href="/clients?status=active" className={cn(tapLinkClasses, "text-primary hover:underline")}>
              {count(activeClients, "active client")}
            </Link>
            {" · "}
            <Link href="/projects" className={cn(tapLinkClasses, "text-primary hover:underline")}>
              {count(activeProjects, "active project")}
            </Link>
            {" · "}
            <Link href="/invoices" className={cn(tapLinkClasses, "text-primary hover:underline")}>
              {count(unpaid.list.length, "unpaid invoice")}
            </Link>
          </span>
        }
      />
      <div className="grid items-start gap-4 lg:grid-cols-[6fr_5fr]">
        <div className="min-w-0">{visits}</div>
        <div className="min-w-0 space-y-4">
          {invoices}
          {contacts}
        </div>
      </div>
    </div>
  );
}
