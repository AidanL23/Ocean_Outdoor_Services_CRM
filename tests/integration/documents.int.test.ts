// Phase 6a: estimates, payments and creating an invoice from an estimate (docs/test-plan.md
// section 8). Needs migration 008.
import { describe, expect, it } from "vitest";
import {
  addPayment,
  changeEstimateStatus,
  createEstimate,
  createInvoiceFromEstimate,
  deleteEstimate,
  saveSentCopy,
  updateDocument,
} from "@/app/documents/actions";
import { GET as getStoredPdf } from "@/app/api/document-pdfs/[id]/route";
import { DOCUMENTS_BUCKET } from "@/lib/documents/storage";
import { clientUsage } from "@/lib/clients/usage";
import { changeInvoiceStatus, createInvoice } from "@/app/invoices/actions";
import { deleteJob } from "@/app/projects/actions";
import { deleteClient } from "@/app/clients/actions";
import { supabase } from "@/lib/supabase/server";
import { expectRedirect, setupTestData } from "./helpers";
import { findRow, form, makeClient, makeInvoice, makeJob, makeLineItem } from "./fixtures";

const t = setupTestData();
const noPrev = { error: null };

/** A new estimate for the project, through the app; returns its id. */
async function newEstimate(jobId: string) {
  const url = await expectRedirect(createEstimate(jobId));
  const match = url.match(/^\/estimates\/([0-9a-f-]+)\/edit$/);
  if (!match) throw new Error(`Unexpected redirect ${url}`);
  return match[1];
}

async function projectNumber(jobId: string) {
  return (await findRow("jobs", jobId))!.project_number as number;
}

async function paymentsOf(documentId: string) {
  const { data, error } = await supabase.from("payments").select("*").eq("invoice_id", documentId);
  if (error) throw new Error(error.message);
  return data;
}

describe("estimates", () => {
  it("are drafts numbered after their project, with the project's title and the settings' wording", async () => {
    const clientId = await makeClient(t.name("Estimate"));
    const jobId = await makeJob(clientId);
    const p = await projectNumber(jobId);
    const { data: settings } = await supabase.from("app_settings").select("*").single();

    const first = await newEstimate(jobId);
    const second = await newEstimate(jobId);

    expect(await findRow("invoices", first)).toMatchObject({
      document_type: "estimate",
      status: "draft",
      number: `P${p}`,
      title: "Test job",
      payment_terms_text: settings!.estimate_payment_terms_text,
      approval_text: settings!.estimate_approval_text,
    });
    expect(await findRow("invoices", second)).toMatchObject({ number: `P${p}-2` });
  });

  it("share their number with the project's invoice", async () => {
    const clientId = await makeClient(t.name("Shared number"));
    const jobId = await makeJob(clientId);
    const p = await projectNumber(jobId);
    const estimateId = await newEstimate(jobId);
    const invoiceUrl = await expectRedirect(
      createInvoice(noPrev, form({ client_id: clientId, job_id: jobId, invoice_date: "2026-12-02", tax_rate: "0" }))
    );
    const invoiceId = invoiceUrl.split("/").pop()!;

    expect(await findRow("invoices", estimateId)).toMatchObject({ number: `P${p}` });
    expect(await findRow("invoices", invoiceId)).toMatchObject({ number: `P${p}`, document_type: "invoice" });
  });

  it("must belong to a project, and can't take an invoice status", async () => {
    const clientId = await makeClient(t.name("Estimate rules"));
    const noProject = await supabase
      .from("invoices")
      .insert({ client_id: clientId, document_type: "estimate", status: "draft" })
      .select("id");
    expect(noProject.error?.message).toMatch(/must belong to a project/);

    const estimateId = await newEstimate(await makeJob(clientId));
    const paid = await supabase.from("invoices").update({ status: "paid" }).eq("id", estimateId);
    expect(paid.error?.message).toMatch(/invoices_status_check/);
    expect((await changeInvoiceStatus(estimateId, noPrev, form({ status: "paid" }))).error).toMatch(/estimate/);
  });

  it("saves the allowance, deposit and wording, and rejects an unknown placeholder", async () => {
    const clientId = await makeClient(t.name("Estimate edit"));
    const estimateId = await newEstimate(await makeJob(clientId));
    const fields = {
      invoice_date: "2026-09-15",
      due_date: "2026-09-30",
      tax_rate: "0",
      allowance_amount: "1030",
      deposit_amount: "3305",
      deposit_description: "Materials and Equipment Rental",
      approval_text: "Send the {deposit} deposit.",
    };

    expect(await expectRedirect(updateDocument(estimateId, noPrev, form(fields)))).toBe(`/estimates/${estimateId}`);
    expect(await findRow("invoices", estimateId)).toMatchObject({
      allowance_amount: 1030,
      deposit_amount: 3305,
      approval_text: "Send the {deposit} deposit.",
    });

    const bad = await updateDocument(estimateId, noPrev, form({ ...fields, approval_text: "{deposti}" }));
    expect(bad.error).toMatch(/unknown placeholder/);
  });

  it("can move to any status", async () => {
    const clientId = await makeClient(t.name("Estimate status"));
    const estimateId = await newEstimate(await makeJob(clientId));
    expect(await changeEstimateStatus(estimateId, noPrev, form({ status: "declined" }))).toEqual({ error: null, saved: true });
    expect(await changeEstimateStatus(estimateId, noPrev, form({ status: "accepted" }))).toEqual({ error: null, saved: true });
    expect(await findRow("invoices", estimateId)).toMatchObject({ status: "accepted" });
  });
});

describe("create invoice from estimate", () => {
  it("copies the title, summary and lines, moves the deposit and marks the estimate accepted", async () => {
    const clientId = await makeClient(t.name("From estimate"));
    const jobId = await makeJob(clientId);
    const estimateId = await newEstimate(jobId);
    await makeLineItem(estimateId, "Materials");
    await makeLineItem(estimateId, "Labor");
    await addPayment(estimateId, noPrev, form({ payment_date: "2026-09-24", amount: "3305", method: "Zelle" }));

    const url = await expectRedirect(createInvoiceFromEstimate(estimateId));
    const invoiceId = url.split("/").pop()!;

    expect(await findRow("invoices", invoiceId)).toMatchObject({
      document_type: "invoice",
      status: "unpaid",
      estimate_id: estimateId,
      job_id: jobId,
      title: "Test job",
    });
    const { data: lines } = await supabase.from("invoice_line_items").select("description").eq("invoice_id", invoiceId);
    expect(lines!.map((l) => l.description).sort()).toEqual(["Labor", "Materials"]);
    expect(await paymentsOf(estimateId)).toEqual([]);
    expect(await paymentsOf(invoiceId)).toMatchObject([{ amount: 3305, is_deposit: true, payment_date: "2026-09-24" }]);
    expect(await findRow("invoices", estimateId)).toMatchObject({ status: "accepted" });
  });

  it("is refused a second time, and the estimate then takes no more payments", async () => {
    const clientId = await makeClient(t.name("Second invoice"));
    const estimateId = await newEstimate(await makeJob(clientId));
    await expectRedirect(createInvoiceFromEstimate(estimateId));

    await expect(createInvoiceFromEstimate(estimateId)).rejects.toThrow(/already created/);
    const late = await addPayment(estimateId, noPrev, form({ payment_date: "2026-10-01", amount: "500" }));
    expect(late.error).toMatch(/Record the payment on the invoice/);
    expect(await paymentsOf(estimateId)).toEqual([]);
  });

  it("is refused for a declined estimate", async () => {
    const clientId = await makeClient(t.name("Declined"));
    const estimateId = await newEstimate(await makeJob(clientId));
    await changeEstimateStatus(estimateId, noPrev, form({ status: "declined" }));
    await expect(createInvoiceFromEstimate(estimateId)).rejects.toThrow(/declined/);
  });
});

describe("save sent copy", () => {
  // Makes a real PDF with the installed Edge or Chrome (lib/documents/pdf.ts).
  it(
    "stores the PDF, marks a draft estimate sent, serves it back, and removes it with the client",
    async () => {
      const clientId = await makeClient(t.name("Sent copy"));
      const jobId = await makeJob(clientId);
      const p = await projectNumber(jobId);
      const estimateId = await newEstimate(jobId);
      await makeLineItem(estimateId, "Materials");

      expect(await saveSentCopy(estimateId)).toEqual({ error: null, saved: true });
      expect(await findRow("invoices", estimateId)).toMatchObject({ status: "sent" });

      const { data: files, error } = await supabase
        .from("document_pdfs")
        .select("id, file_name, storage_path")
        .eq("invoice_id", estimateId);
      if (error) throw new Error(error.message);
      expect(files).toHaveLength(1);
      expect(files[0].file_name).toMatch(new RegExp(`^P${p} Estimate - Test job .*\\.pdf$`));

      const response = await getStoredPdf(new Request(`http://localhost/api/document-pdfs/${files[0].id}?download=1`), {
        params: Promise.resolve({ id: files[0].id }),
      });
      expect(response.status).toBe(200);
      expect(response.headers.get("Content-Type")).toBe("application/pdf");
      expect(response.headers.get("Content-Disposition")).toMatch(/^attachment;/);
      const bytes = Buffer.from(await response.arrayBuffer());
      expect(bytes.subarray(0, 5).toString()).toBe("%PDF-");

      // A second copy is kept alongside the first; a sent estimate stays sent.
      await saveSentCopy(estimateId);
      const { count } = await supabase
        .from("document_pdfs")
        .select("id", { count: "exact", head: true })
        .eq("invoice_id", estimateId);
      expect(count).toBe(2);

      // Deleting the client deletes the stored files too (the sweep after each test doesn't).
      await expectRedirect(deleteClient(clientId));
      const stored = await supabase.storage.from(DOCUMENTS_BUCKET).download(files[0].storage_path);
      expect(stored.error).not.toBeNull();
    },
    60_000
  );
});

describe("deleting estimates", () => {
  it("deletes an estimate with its lines", async () => {
    const clientId = await makeClient(t.name("Delete estimate"));
    const jobId = await makeJob(clientId);
    const estimateId = await newEstimate(jobId);
    const lineId = await makeLineItem(estimateId);

    expect(await expectRedirect(deleteEstimate(estimateId))).toBe(`/projects/${jobId}`);
    expect(await findRow("invoices", estimateId)).toBeNull();
    expect(await findRow("invoice_line_items", lineId)).toBeNull();
  });

  it("refuses once it has a deposit, or an invoice was made from it", async () => {
    const clientId = await makeClient(t.name("Delete estimate refused"));
    const withDeposit = await newEstimate(await makeJob(clientId));
    await addPayment(withDeposit, noPrev, form({ payment_date: "2026-09-24", amount: "100" }));
    await expect(deleteEstimate(withDeposit)).rejects.toThrow(/payment/);

    const invoiced = await newEstimate(await makeJob(clientId));
    await expectRedirect(createInvoiceFromEstimate(invoiced));
    await expect(deleteEstimate(invoiced)).rejects.toThrow(/invoice was created/);
  });

  it("a project with only estimates can be deleted, unless one has a payment", async () => {
    const clientId = await makeClient(t.name("Delete project"));
    const jobId = await makeJob(clientId);
    const estimateId = await newEstimate(jobId);
    await expectRedirect(deleteJob(jobId));
    expect(await findRow("jobs", jobId)).toBeNull();
    expect(await findRow("invoices", estimateId)).toBeNull();

    const paidJob = await makeJob(clientId);
    const paidEstimate = await newEstimate(paidJob);
    await addPayment(paidEstimate, noPrev, form({ payment_date: "2026-09-24", amount: "100" }));
    expect(await clientUsage(clientId)).toMatchObject({ estimatePayments: 1 });
    await expect(deleteJob(paidJob)).rejects.toThrow(/payment/);
    expect(await findRow("jobs", paidJob)).not.toBeNull();
  });

  it("a client with only estimates can be deleted; one with an invoice still can't", async () => {
    const clientId = await makeClient(t.name("Delete client"));
    const estimateId = await newEstimate(await makeJob(clientId));
    // What the client's edit page uses to offer the delete.
    expect(await clientUsage(clientId)).toMatchObject({ invoices: 0, estimates: 1, estimatePayments: 0 });
    await expectRedirect(deleteClient(clientId));
    expect(await findRow("clients", clientId)).toBeNull();
    expect(await findRow("invoices", estimateId)).toBeNull();

    const withInvoice = await makeClient(t.name("Delete client invoice"));
    await makeInvoice(withInvoice);
    await expect(deleteClient(withInvoice)).rejects.toThrow(/invoices/);
  });
});
