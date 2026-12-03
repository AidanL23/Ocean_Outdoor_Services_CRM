// Phase 7: drafted monthly maintenance invoices (docs/test-plan.md section 6). Needs migration 010.
import { describe, expect, it } from "vitest";
import { addExtra, deleteAgreement, removeExtra, setVisitStatus, updateVisit } from "@/app/agreements/actions";
import {
  changeInvoiceStatus,
  deleteDraftInvoice,
  deleteLineItem,
  draftMaintenanceInvoices,
  finaliseInvoice,
} from "@/app/invoices/actions";
import { draftMaintenance } from "@/lib/invoices/draft-maintenance";
import { getCompanySettings } from "@/lib/settings";
import { supabase } from "@/lib/supabase/server";
import type { Database } from "@/lib/supabase/types";
import { expectRedirect, setupTestData } from "./helpers";
import { findRow, form, makeClient } from "./fixtures";
import { loadDocument } from "@/lib/documents/load";

const t = setupTestData();
const noPrev = { error: null, saved: false };

// A month well in the past, so drafting the whole database only meets test data.
const MONTH = "2020-10";

async function agreement(clientId: string, fields: { billing_type: "flat_monthly" | "per_visit"; status?: string }) {
  const type = await supabase.from("service_types").select("id").limit(1).single();
  const flat = fields.billing_type === "flat_monthly";
  const { data, error } = await supabase
    .from("service_agreements")
    .insert({
      client_id: clientId,
      service_type_id: type.data!.id,
      status: "active",
      start_date: "2020-03-03",
      end_date: "2020-10-31",
      billing_months: flat ? 8 : null,
      monthly_price: flat ? 146 : null,
      price_per_visit: flat ? null : 65,
      ...fields,
    })
    .select("id")
    .single();
  if (error) throw new Error(error.message);
  return data.id;
}

async function visit(agreementId: string, date = "2020-10-13", status = "done") {
  const { data, error } = await supabase
    .from("agreement_visits")
    .insert({ agreement_id: agreementId, visit_date: date, price: 65, status })
    .select("id")
    .single();
  if (error) throw new Error(error.message);
  return data.id;
}

async function extra(agreementId: string, price = 20, date = "2020-10-13") {
  const { data, error } = await supabase
    .from("agreement_extras")
    .insert({ agreement_id: agreementId, extra_date: date, description: "Pet waste cleaning fee", price })
    .select("id")
    .single();
  if (error) throw new Error(error.message);
  return data.id;
}

async function invoices(clientId: string) {
  const { data, error } = await supabase
    .from("invoices")
    .select("id, number, status, billing_month, invoice_line_items(id, unit_price, visit_id, extra_id, agreement_id)")
    .eq("client_id", clientId)
    .order("invoice_number");
  if (error) throw new Error(error.message);
  return data;
}

const prices = (invoice: { invoice_line_items: { unit_price: number }[] }) =>
  invoice.invoice_line_items.map((l) => Number(l.unit_price)).sort((a, b) => a - b);

const draft = (clientId: string) => draftMaintenance(MONTH, { clientId });

describe("drafting a month", () => {
  it("makes one draft with the month's $146 and its extras, and running again adds nothing", async () => {
    const clientId = await makeClient(t.name("Orange St"));
    const id = await agreement(clientId, { billing_type: "flat_monthly" });
    await visit(id);
    await extra(id);
    await extra(id, 50, "2020-09-29");

    expect(await draft(clientId)).toMatchObject({ created: 1, added: 2 });
    expect(await draft(clientId)).toMatchObject({ created: 0, added: 0 });

    const [invoice, ...others] = await invoices(clientId);
    expect(others).toEqual([]);
    expect(invoice).toMatchObject({ number: null, status: "draft", billing_month: "2020-10-01" });
    expect(prices(invoice)).toEqual([20, 146]);
  });

  it("puts all of a client's agreements on one draft, per-visit ones by done visit", async () => {
    const clientId = await makeClient(t.name("Two agreements"));
    await agreement(clientId, { billing_type: "flat_monthly" });
    const perVisit = await agreement(clientId, { billing_type: "per_visit" });
    await visit(perVisit, "2020-10-06");
    await visit(perVisit, "2020-10-13", "skipped");

    await draft(clientId);
    const [invoice] = await invoices(clientId);
    expect(prices(invoice)).toEqual([65, 146]);
  });

  it("refuses a month that hasn't started", async () => {
    const result = await draftMaintenanceInvoices({ error: null }, form({ month: "2999-01" }));
    expect(result.error).toBe("That month hasn't started yet.");
  });

  it("adds an extra logged afterwards to the open draft, and takes it off when removed", async () => {
    const clientId = await makeClient(t.name("Late extra"));
    const id = await agreement(clientId, { billing_type: "flat_monthly" });
    await draft(clientId);

    const added = await addExtra(id, null, noPrev, form({ description: "Hedge trimming", price: "40", extra_date: "2020-10-20" }));
    expect(added.error).toBeNull();
    let [invoice] = await invoices(clientId);
    expect(prices(invoice)).toEqual([40, 146]);

    await removeExtra(invoice.invoice_line_items.find((l) => l.extra_id)!.extra_id!);
    [invoice] = await invoices(clientId);
    expect(prices(invoice)).toEqual([146]);
  });

  it("follows a visit marked done, and undone, on the open draft", async () => {
    const clientId = await makeClient(t.name("Visit done later"));
    const id = await agreement(clientId, { billing_type: "per_visit" });
    await visit(id, "2020-10-06");
    const later = await visit(id, "2020-10-13", "planned");
    await draft(clientId);

    await setVisitStatus(later, noPrev, form({ status: "done" }));
    expect(prices((await invoices(clientId))[0])).toEqual([65, 65]);

    await setVisitStatus(later, noPrev, form({ status: "planned" }));
    expect(prices((await invoices(clientId))[0])).toEqual([65]);
  });
});

describe("changes after drafting", () => {
  it("keeps a waived price when the visit moves within its month", async () => {
    const clientId = await makeClient(t.name("Moved visit"));
    const id = await agreement(clientId, { billing_type: "per_visit" });
    const visitId = await visit(id);
    const extraId = await extra(id);
    await supabase.from("agreement_extras").update({ visit_id: visitId }).eq("id", extraId);
    await draft(clientId);
    const [before] = await invoices(clientId);
    await supabase.from("invoice_line_items").update({ unit_price: 0 }).eq("invoice_id", before.id);

    expect((await updateVisit(visitId, noPrev, form({ visit_date: "2020-10-14" }))).error).toBeNull();
    const [after] = await invoices(clientId);
    // The visit's line and its extra's stay, still waived, and take the new date.
    expect(prices(after)).toEqual([0, 0]);
    const { data: lines } = await supabase.from("invoice_line_items").select("line_date").eq("invoice_id", before.id);
    expect(lines!.map((l) => l.line_date)).toEqual(["2020-10-14", "2020-10-14"]);
  });

  it("rebuilds draft lines when the price changes, and fixes the start month and type once billed", async () => {
    const clientId = await makeClient(t.name("Edited agreement"));
    const id = await agreement(clientId, { billing_type: "flat_monthly" });
    await draft(clientId);
    const change = (fields: Database["public"]["Tables"]["service_agreements"]["Update"]) => supabase.from("service_agreements").update(fields).eq("id", id);

    expect((await change({ monthly_price: 160 })).error).toBeNull();
    await draft(clientId);
    const [invoice] = await invoices(clientId);
    expect(prices(invoice)).toEqual([160]);

    await finaliseInvoice(invoice.id);
    expect((await change({ start_date: "2020-04-01" })).error?.message).toMatch(/start month can't change/);
    expect(
      (await change({ billing_type: "per_visit", billing_months: null, monthly_price: null, price_per_visit: 65 })).error
        ?.message
    ).toMatch(/billing type can't change/);
    // October is the eighth month from March.
    expect((await change({ billing_months: 7 })).error?.message).toMatch(/at least 8 billing months/);
    expect((await change({ billing_months: 9 })).error).toBeNull();
    // A later day in the same month, or a new price for months to come, is fine.
    expect((await change({ start_date: "2020-03-10", monthly_price: 170 })).error).toBeNull();
    expect(prices((await invoices(clientId))[0])).toEqual([160]);
  });

  it("won't delete an agreement with a month on a finalised invoice", async () => {
    const clientId = await makeClient(t.name("Billed delete"));
    const id = await agreement(clientId, { billing_type: "flat_monthly" });
    await draft(clientId);
    const [invoice] = await invoices(clientId);
    await finaliseInvoice(invoice.id);
    await expect(deleteAgreement(id)).rejects.toThrow(/billed on invoice/);
  });

  it("keeps a due date set by hand when finalising", async () => {
    const clientId = await makeClient(t.name("Hand due date"));
    await agreement(clientId, { billing_type: "flat_monthly" });
    await draft(clientId);
    const [invoice] = await invoices(clientId);
    await supabase.from("invoices").update({ due_date: "2999-01-31" }).eq("id", invoice.id);
    await finaliseInvoice(invoice.id);
    expect(await findRow("invoices", invoice.id)).toMatchObject({ due_date: "2999-01-31" });
  });
});

describe("a maintenance invoice's address", () => {
  it("is the billed agreement's property, not the client's first", async () => {
    const clientId = await makeClient(t.name("Two properties"));
    const property = async (address: string, created_at: string) => {
      const { data, error } = await supabase.from("properties").insert({ client_id: clientId, address, created_at }).select("id").single();
      if (error) throw new Error(error.message);
      return data.id;
    };
    await property("1 First St", "2020-01-01T00:00:00Z");
    const second = await property("2 Second St", "2020-01-02T00:00:00Z");
    const id = await agreement(clientId, { billing_type: "per_visit" });
    await supabase.from("service_agreements").update({ property_id: second }).eq("id", id);
    await visit(id);
    await extra(id);
    await draft(clientId);

    const [invoice] = await invoices(clientId);
    expect((await loadDocument(invoice.id))!.model.billTo.lines).toEqual(["2 Second St"]);
  });
});

describe("finalising, voiding and deleting", () => {
  it("numbers a draft on finalising and then keeps what it billed in place", async () => {
    const clientId = await makeClient(t.name("Finalise"));
    const id = await agreement(clientId, { billing_type: "per_visit" });
    const visitId = await visit(id);
    const extraId = await extra(id);
    await draft(clientId);
    const next = (await getCompanySettings()).next_maintenance_number;

    const [before] = await invoices(clientId);
    expect(await finaliseInvoice(before.id)).toMatchObject({ error: null });
    const [invoice] = await invoices(clientId);
    expect(invoice).toMatchObject({ number: `M${next}`, status: "unpaid" });
    expect((await finaliseInvoice(before.id)).error).toMatch(/isn't a draft/);

    expect((await setVisitStatus(visitId, noPrev, form({ status: "planned" }))).error).toMatch(`billed on invoice M${next}`);
    await expect(removeExtra(extraId)).rejects.toThrow(`billed on invoice M${next}`);
    await expect(deleteLineItem(invoice.id, invoice.invoice_line_items[0].id)).rejects.toThrow(/finalised invoice/);
    await expect(deleteDraftInvoice(invoice.id)).rejects.toThrow(/Only a draft/);

    // Something logged late goes on a new draft; what is billed isn't billed again.
    await extra(id, 30, "2020-10-27");
    expect(await draft(clientId)).toMatchObject({ created: 1, added: 1 });
    expect((await invoices(clientId)).map(prices)).toEqual([[20, 65], [30]]);
  });

  it("deleting a draft frees what it billed and uses up no number", async () => {
    const clientId = await makeClient(t.name("Delete draft"));
    await agreement(clientId, { billing_type: "flat_monthly" });
    await draft(clientId);
    const next = (await getCompanySettings()).next_maintenance_number;

    const [invoice] = await invoices(clientId);
    expect(await expectRedirect(deleteDraftInvoice(invoice.id))).toBe("/invoices");
    expect(await findRow("invoices", invoice.id)).toBeNull();
    expect((await getCompanySettings()).next_maintenance_number).toBe(next);
    expect(await draft(clientId)).toMatchObject({ created: 1, added: 1 });
  });

  it("voiding lets the month be drafted again", async () => {
    const clientId = await makeClient(t.name("Void and redraft"));
    await agreement(clientId, { billing_type: "flat_monthly" });
    await draft(clientId);
    const [invoice] = await invoices(clientId);
    await finaliseInvoice(invoice.id);

    await changeInvoiceStatus(invoice.id, { error: null }, form({ status: "void", status_reason: "Wrong", status_date: "2020-11-01" }));
    expect(await draft(clientId)).toMatchObject({ created: 1, added: 1 });
  });

  it("keeps an uncollectible invoice's charges billed", async () => {
    const clientId = await makeClient(t.name("Uncollectible"));
    await agreement(clientId, { billing_type: "flat_monthly" });
    await draft(clientId);
    const [invoice] = await invoices(clientId);
    await finaliseInvoice(invoice.id);

    await changeInvoiceStatus(invoice.id, { error: null }, form({ status: "uncollectible", status_reason: "No reply", status_date: "2020-11-01" }));
    expect(await draft(clientId)).toMatchObject({ created: 0, added: 0 });
  });

  it("never goes back to draft, and a draft can't be voided (database)", async () => {
    const clientId = await makeClient(t.name("Draft rules"));
    await agreement(clientId, { billing_type: "flat_monthly" });
    await draft(clientId);
    const [invoice] = await invoices(clientId);

    const voided = await supabase.from("invoices").update({ status: "void", status_reason: "x", status_date: "2020-11-01" }).eq("id", invoice.id);
    expect(voided.error?.message).toMatch(/only be finalised or deleted/);

    await finaliseInvoice(invoice.id);
    const back = await supabase.from("invoices").update({ status: "draft" }).eq("id", invoice.id);
    expect(back.error?.message).toMatch(/can't go back to a draft/);
  });
});
