// Phase 4 edits: notes and invoices (docs/test-plan.md section 6). Needs migration 005.
import { describe, expect, it } from "vitest";
import { deleteActivityNote, updateActivityNote } from "@/app/clients/actions";
import {
  addLineItem,
  changeInvoiceStatus,
  createInvoice,
  deleteLineItem,
  updateLineItem,
} from "@/app/invoices/actions";
import { updateDocument } from "@/app/documents/actions";
import { supabase } from "@/lib/supabase/server";
import { addDays } from "@/lib/agreements/schedule";
import { calendarDate } from "@/lib/contact/last-contact";
import { APP_TIME_ZONE } from "@/lib/time-zone";
import { expectRedirect, setupTestData } from "./helpers";
import {
  findRow,
  form,
  lastContact,
  makeClient,
  makeInvoice,
  makeJob,
  makeLineItem,
  makeNote,
} from "./fixtures";

const t = setupTestData();
const noPrev = { error: null };

describe("activity notes", () => {
  it("editing a note's date moves Last Contact with it", async () => {
    const clientId = await makeClient(t.name("Note edit"));
    const noteId = await makeNote(clientId, { contact_date: "2026-10-01T14:00:00Z" });

    // 2026-11-02 09:30 in New York (EST, UTC-5) is 14:30 UTC.
    const result = await updateActivityNote(
      noteId,
      noPrev,
      form({ content: " Called back ", author: "Robbie", contact_date: "2026-11-02T09:30" })
    );

    expect(result.error).toBeNull();
    expect(await findRow("activity_logs", noteId)).toMatchObject({ content: "Called back", author: "Robbie" });
    expect(new Date((await lastContact(clientId))!).toISOString()).toBe("2026-11-02T14:30:00.000Z");
  });

  it("rejects an empty note or a future date, and keeps the note", async () => {
    const clientId = await makeClient(t.name("Note bad"));
    const noteId = await makeNote(clientId, { content: "Original" });

    const empty = await updateActivityNote(noteId, noPrev, form({ content: " ", contact_date: "2026-11-02T09:30" }));
    expect(empty.error).toMatch(/can't be empty/);
    const future = await updateActivityNote(noteId, noPrev, form({ content: "x", contact_date: "2999-01-01T09:00" }));
    expect(future.error).toMatch(/future/);
    expect(await findRow("activity_logs", noteId)).toMatchObject({ content: "Original" });
  });

  it("deleting a note recomputes Last Contact, and leaves other notes", async () => {
    const clientId = await makeClient(t.name("Note delete"));
    const older = await makeNote(clientId, { contact_date: "2026-09-01T12:00:00Z" });
    const newer = await makeNote(clientId, { contact_date: "2026-10-01T12:00:00Z" });

    await deleteActivityNote(newer);

    expect(await findRow("activity_logs", newer)).toBeNull();
    expect(await findRow("activity_logs", older)).not.toBeNull();
    expect(new Date((await lastContact(clientId))!).toISOString()).toBe("2026-09-01T12:00:00.000Z");

    await deleteActivityNote(older);
    expect(await lastContact(clientId)).toBeNull();
  });
});

async function unpaidCount(clientId: string) {
  const { count, error } = await supabase
    .from("invoices")
    .select("id", { count: "exact", head: true })
    .eq("client_id", clientId)
    .eq("status", "unpaid");
  if (error) throw new Error(error.message);
  return count;
}

describe("invoice status", () => {
  it("void keeps the invoice and its lines, records why, and drops it from the unpaid count", async () => {
    const clientId = await makeClient(t.name("Void"));
    const invoiceId = await makeInvoice(clientId);
    const lineId = await makeLineItem(invoiceId);
    expect(await unpaidCount(clientId)).toBe(1);

    const result = await changeInvoiceStatus(
      invoiceId,
      noPrev,
      form({ status: "void", status_reason: "Duplicate", status_date: "2026-11-30" })
    );

    expect(result).toEqual({ error: null, saved: true });
    expect(await findRow("invoices", invoiceId)).toMatchObject({
      status: "void",
      status_reason: "Duplicate",
      status_date: "2026-11-30",
    });
    expect(await findRow("invoice_line_items", lineId)).not.toBeNull();
    expect(await unpaidCount(clientId)).toBe(0);
  });

  it("a void invoice can't be changed back, edited, or have its lines changed", async () => {
    const clientId = await makeClient(t.name("Void locked"));
    const invoiceId = await makeInvoice(clientId);
    const lineId = await makeLineItem(invoiceId);
    await changeInvoiceStatus(invoiceId, noPrev, form({ status: "void", status_reason: "x", status_date: "2026-11-30" }));

    expect((await changeInvoiceStatus(invoiceId, noPrev, form({ status: "unpaid" }))).error).toMatch(/void/);
    const header = form({ client_id: clientId, invoice_date: "2026-11-30", tax_rate: "0" });
    expect((await updateDocument(invoiceId, noPrev, header)).error).toMatch(/void/);
    const line = form({ description: "New", qty: "1", unit_price: "5" });
    expect((await addLineItem(invoiceId, noPrev, line)).error).toMatch(/void/);
    expect((await updateLineItem(invoiceId, lineId, noPrev, line)).error).toMatch(/void/);
    await expect(deleteLineItem(invoiceId, lineId)).rejects.toThrow(/void/);

    expect(await findRow("invoices", invoiceId)).toMatchObject({ status: "void" });
    expect(await findRow("invoice_line_items", lineId)).toMatchObject({ description: "Test line" });
  });

  it("uncollectible can later be marked paid, which clears the reason", async () => {
    const clientId = await makeClient(t.name("Uncollectible"));
    const invoiceId = await makeInvoice(clientId);

    await changeInvoiceStatus(
      invoiceId,
      noPrev,
      form({ status: "uncollectible", status_reason: "Moved away", status_date: "2026-11-30" })
    );
    expect(await unpaidCount(clientId)).toBe(0);

    expect((await changeInvoiceStatus(invoiceId, noPrev, form({ status: "paid" }))).error).toBeNull();
    expect(await findRow("invoices", invoiceId)).toMatchObject({
      status: "paid",
      status_reason: null,
      status_date: null,
    });
  });

  it("rejects an unknown status, and voiding without a reason (G4)", async () => {
    const clientId = await makeClient(t.name("Status bad"));
    const invoiceId = await makeInvoice(clientId);

    expect((await changeInvoiceStatus(invoiceId, noPrev, form({ status: "deleted" }))).error).toMatch(/Unknown/);
    expect((await changeInvoiceStatus(invoiceId, noPrev, form({ status: "void", status_date: "2026-11-30" }))).error)
      .toMatch(/reason/);
    expect(await findRow("invoices", invoiceId)).toMatchObject({ status: "unpaid" });
  });
});

describe("invoice header", () => {
  it("updates the dates, tax rate and message, but never the client or project", async () => {
    const clientId = await makeClient(t.name("Header"));
    const otherId = await makeClient(t.name("Header other"));
    const jobId = await makeJob(clientId);
    const invoiceId = await makeInvoice(clientId, { job_id: jobId });

    const url = await expectRedirect(
      updateDocument(
        invoiceId,
        noPrev,
        form({
          // Ignored: the client and project are fixed once the invoice exists (Phase 5).
          client_id: otherId,
          job_id: "",
          invoice_date: "2026-11-01",
          due_date: "2026-11-11",
          tax_rate: "0",
          message: "Thanks",
        })
      )
    );

    expect(url).toBe(`/invoices/${invoiceId}`);
    expect(await findRow("invoices", invoiceId)).toMatchObject({
      client_id: clientId,
      job_id: jobId,
      invoice_date: "2026-11-01",
      due_date: "2026-11-11",
      tax_rate: 0,
      message: "Thanks",
    });
  });

  it("rejects a blank tax rate instead of saving 0% (gap G2)", async () => {
    const clientId = await makeClient(t.name("Header tax"));
    const invoiceId = await makeInvoice(clientId);
    const result = await updateDocument(invoiceId, noPrev, form({ invoice_date: "2026-11-01", tax_rate: "" }));
    expect(result.error).toMatch(/tax rate/);
  });
});

describe("createInvoice", () => {
  it("links one of the client's projects, and refuses another client's project", async () => {
    const clientId = await makeClient(t.name("Create invoice"));
    const otherId = await makeClient(t.name("Create invoice other"));
    const jobId = await makeJob(clientId);
    const otherJobId = await makeJob(otherId);

    const refused = await createInvoice(noPrev, form({ client_id: clientId, job_id: otherJobId }));
    expect(refused.error).toMatch(/belongs to another client/);
    const { count } = await supabase
      .from("invoices")
      .select("id", { count: "exact", head: true })
      .eq("client_id", clientId);
    expect(count).toBe(0);

    const url = await expectRedirect(createInvoice(noPrev, form({ client_id: clientId, job_id: jobId })));
    expect(url).toMatch(/^\/invoices\/[^/]+\/edit$/);
    const invoiceId = url.split("/")[2];
    expect(await findRow("invoices", invoiceId)).toMatchObject({ client_id: clientId, job_id: jobId });
  });

  it("starts the dates, tax rate and message from settings, and opens the edit page", async () => {
    const clientId = await makeClient(t.name("Create invoice defaults"));
    const { data: settings } = await supabase.from("app_settings").select("*").single();
    const url = await expectRedirect(createInvoice(noPrev, form({ client_id: clientId })));
    const row = (await findRow("invoices", url.split("/")[2]))!;

    const today = calendarDate(new Date(), APP_TIME_ZONE);
    expect(row).toMatchObject({
      job_id: null,
      document_type: "invoice",
      invoice_date: today,
      due_date: addDays(today, settings!.invoice_due_days),
      tax_rate: settings!.default_tax_rate,
      message: settings!.invoice_message || null,
    });
  });

  it("needs a client", async () => {
    expect((await createInvoice(noPrev, form({ client_id: "" }))).error).toMatch(/client/);
  });
});

describe("invoice line items", () => {
  it("updateLineItem saves a valid line", async () => {
    const clientId = await makeClient(t.name("Line edit"));
    const invoiceId = await makeInvoice(clientId);
    const lineId = await makeLineItem(invoiceId);

    const result = await updateLineItem(
      invoiceId,
      lineId,
      noPrev,
      form({ description: "Mulch", qty: "3", unit_price: "19.99", discount_pct: "10", action: "Material" })
    );

    expect(result.error).toBeNull();
    expect(await findRow("invoice_line_items", lineId)).toMatchObject({
      description: "Mulch",
      qty: 3,
      unit_price: 19.99,
      discount_pct: 10,
    });
  });

  it("addLineItem rejects bad values and inserts nothing (G3)", async () => {
    const clientId = await makeClient(t.name("Line bad"));
    const invoiceId = await makeInvoice(clientId);

    for (const fields of <Record<string, string>[]>[
      { description: "x", qty: "0", unit_price: "5" },
      { description: "x", qty: "1", unit_price: "-5" },
      { description: "x", qty: "1", unit_price: "5", discount_pct: "150" },
      { description: "x", qty: "abc", unit_price: "5" },
    ]) {
      expect((await addLineItem(invoiceId, noPrev, form(fields))).error).not.toBeNull();
    }
    const { count } = await supabase
      .from("invoice_line_items")
      .select("id", { count: "exact", head: true })
      .eq("invoice_id", invoiceId);
    expect(count).toBe(0);
  });

  it("edit and delete with another invoice's id leave the line alone (G5)", async () => {
    const clientId = await makeClient(t.name("Line mismatch"));
    const invoiceId = await makeInvoice(clientId);
    const otherInvoiceId = await makeInvoice(clientId);
    const lineId = await makeLineItem(invoiceId);

    const edit = await updateLineItem(otherInvoiceId, lineId, noPrev, form({ description: "Hijack", qty: "1", unit_price: "1" }));
    expect(edit.error).toMatch(/no longer exists/);
    await deleteLineItem(otherInvoiceId, lineId);

    expect(await findRow("invoice_line_items", lineId)).toMatchObject({ description: "Test line" });
  });

  it("deleteLineItem removes only that line", async () => {
    const clientId = await makeClient(t.name("Line delete"));
    const invoiceId = await makeInvoice(clientId);
    const gone = await makeLineItem(invoiceId, "Gone");
    const kept = await makeLineItem(invoiceId, "Kept");

    await deleteLineItem(invoiceId, gone);

    expect(await findRow("invoice_line_items", gone)).toBeNull();
    expect(await findRow("invoice_line_items", kept)).not.toBeNull();
  });
});
