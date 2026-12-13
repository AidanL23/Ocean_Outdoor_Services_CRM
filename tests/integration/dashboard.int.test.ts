// Phase 8d: what the dashboard and the clients search read (docs/test-plan.md section 6).
import { describe, expect, it } from "vitest";
import { addDays } from "@/lib/agreements/schedule";
import { searchClients } from "@/lib/clients/load";
import { calendarDate } from "@/lib/contact/last-contact";
import { loadDashboard } from "@/lib/dashboard/load";
import { APP_TIME_ZONE } from "@/lib/time-zone";
import { supabase } from "@/lib/supabase/server";
import { setupTestData } from "./helpers";
import { makeAgreement, makeClient, makeInvoice, makeJob, makeLineItem, makeNote, makeProperty } from "./fixtures";

const t = setupTestData();
const now = new Date();
const today = calendarDate(now, APP_TIME_ZONE);

function ok(result: { error: { message: string } | null }) {
  if (result.error) throw new Error(result.error.message);
}

describe("searchClients (integration)", () => {
  it("finds a client by name, phone digits and property address", async () => {
    const id = await makeClient(t.name("Search"));
    ok(await supabase.from("clients").update({ phone: "(555) 867-5309" }).eq("id", id));
    const address = `48 ${t.name("Maple")} Rd`;
    await makeProperty(id, address);

    const find = async (q: string) => (await searchClients(q)).find((c) => c.id === id);
    expect(await find(t.name("search").toLowerCase())).toMatchObject({ matchedAddress: null });
    expect(await find("8675309")).toMatchObject({ matchedAddress: null });
    expect(await find(t.name("Maple"))).toMatchObject({ matchedAddress: address });
    expect(await find("no such client")).toBeUndefined();
    expect(await find("")).toBeDefined();
  });
});

describe("loadDashboard (integration)", () => {
  it("lists an unpaid invoice with what is still owed, and leaves out a paid one", async () => {
    const clientId = await makeClient(t.name("Owes"));
    const jobId = await makeJob(clientId);
    const unpaid = await makeInvoice(clientId, { job_id: jobId });
    await makeLineItem(unpaid); // $100
    ok(await supabase.from("invoices").update({ tax_rate: 0, due_date: addDays(today, -1) }).eq("id", unpaid));
    ok(await supabase.from("payments").insert({ invoice_id: unpaid, payment_date: today, amount: 40 }));
    const paid = await makeInvoice(clientId, { job_id: jobId, status: "paid" });

    const { unpaid: summary } = await loadDashboard(now);
    expect(summary.list.find((i) => i.id === unpaid)).toMatchObject({
      clientName: t.name("Owes"),
      amountDue: 60,
      overdue: true,
    });
    expect(summary.list.some((i) => i.id === paid)).toBe(false);
  });

  it("marks an unpaid invoice whose payments cover it as paid in full", async () => {
    const clientId = await makeClient(t.name("PaidUp"));
    const id = await makeInvoice(clientId, { job_id: await makeJob(clientId) });
    await makeLineItem(id); // $100
    ok(await supabase.from("invoices").update({ tax_rate: 0, due_date: addDays(today, -1) }).eq("id", id));
    ok(await supabase.from("payments").insert({ invoice_id: id, payment_date: today, amount: 100 }));

    const { unpaid } = await loadDashboard(now);
    expect(unpaid.list.find((i) => i.id === id)).toMatchObject({ amountDue: 0, paidInFull: true, overdue: false });
  });

  it("lists planned visits: the coming week, and past ones not marked, until an agreement ended", async () => {
    const clientId = await makeClient(t.name("Visits"));
    const propertyId = await makeProperty(clientId, "1 Visit St");
    const active = await makeAgreement(clientId, { property_id: propertyId });
    const ended = await makeAgreement(clientId, { status: "ended" });
    ok(await supabase.from("service_agreements").update({ ended_on: addDays(today, -2) }).eq("id", ended.agreementId));
    const add = async (agreement_id: string, visit_date: string, status = "planned") => {
      const { data, error } = await supabase
        .from("agreement_visits")
        .insert({ agreement_id, visit_date, price: 40, status })
        .select("id")
        .single();
      if (error) throw new Error(error.message);
      return data.id;
    };
    const next = await add(active.agreementId, today);
    const late = await add(active.agreementId, addDays(today, -1));
    const beforeEnd = await add(ended.agreementId, addDays(today, -2));
    const hidden = [
      await add(active.agreementId, addDays(today, 7)),
      await add(active.agreementId, addDays(today, -2), "done"),
      await add(ended.agreementId, today),
      await add(ended.agreementId, addDays(today, -1)),
    ];

    const { notMarked, days } = await loadDashboard(now);
    expect(days.find((d) => d.date === today)?.visits.find((v) => v.id === next)).toMatchObject({
      clientName: t.name("Visits"),
      agreementId: active.agreementId,
      what: expect.stringMatching(/, on call · 1 Visit St$/),
    });
    expect(notMarked.some((v) => v.id === late)).toBe(true);
    expect(notMarked.some((v) => v.id === beforeEnd)).toBe(true);
    const shown = [...notMarked, ...days.flatMap((d) => d.visits)].map((v) => v.id);
    expect(shown.filter((id) => hidden.includes(id))).toEqual([]);
  });

  it("still shows the coming week after more than 1,000 unmarked visits", async () => {
    const clientId = await makeClient(t.name("Backlog"));
    const { agreementId } = await makeAgreement(clientId);
    const past = Array.from({ length: 1001 }, (_, i) => ({
      agreement_id: agreementId,
      visit_date: addDays("2026-05-01", -1 - i),
      price: 40,
      status: "planned",
    }));
    ok(await supabase.from("agreement_visits").insert(past));
    ok(await supabase.from("agreement_visits").insert({ ...past[0], visit_date: today }));

    const { notMarked, days } = await loadDashboard(now);
    const mine = (visits: { agreementId: string }[]) => visits.filter((v) => v.agreementId === agreementId).length;
    expect(mine(notMarked)).toBe(1002); // and the one makeAgreement adds
    expect(mine(days.flatMap((d) => d.visits))).toBe(1);
  });

  it("lists a client not contacted for a long time, but not one contacted today", async () => {
    const overdue = await makeClient(t.name("Overdue"));
    await makeNote(overdue, { contact_date: "2020-01-01T12:00:00Z" });
    const recent = await makeClient(t.name("Recent"));
    await makeNote(recent);

    const ids = (await loadDashboard(now)).contact.map((c) => c.id);
    expect(ids).toContain(overdue);
    expect(ids).not.toContain(recent);
  });
});
