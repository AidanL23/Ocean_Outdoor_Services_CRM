// Phase 4 delete and archive rules (docs/test-plan.md section 6). Needs migration 005.
import { describe, expect, it } from "vitest";
import { deleteClient, deleteProperty, updateProperty } from "@/app/clients/actions";
import { archiveJob, createJob, deleteJob, unarchiveJob, updateJob } from "@/app/projects/actions";
import { deleteAgreement } from "@/app/agreements/actions";
import { supabase } from "@/lib/supabase/server";
import { expectRedirect, setupTestData } from "./helpers";
import {
  findRow,
  form,
  lastContact,
  makeAgreement,
  makeClient,
  makeExtra,
  makeInvoice,
  makeJob,
  makeNote,
  makeProperty,
} from "./fixtures";

const t = setupTestData();

describe("migration 005 constraints", () => {
  it("rejects an unknown or missing job status", async () => {
    const clientId = await makeClient(t.name("Job check"));
    const bad = await supabase.from("jobs").insert({ client_id: clientId, title: "x", status: "done" });
    expect(bad.error?.message).toMatch(/jobs_status_check/);
    const missing = await supabase.from("jobs").insert({ client_id: clientId, title: "x", status: null as unknown as string });
    expect(missing.error?.message).toMatch(/null value/);
  });

  it("rejects an unknown invoice status, and void without a reason (G4)", async () => {
    const clientId = await makeClient(t.name("Invoice check"));
    const bad = await supabase.from("invoices").insert({ client_id: clientId, status: "deleted" });
    expect(bad.error?.message).toMatch(/invoices_status_check/);
    const noReason = await supabase.from("invoices").insert({ client_id: clientId, status: "void" });
    expect(noReason.error?.message).toMatch(/invoices_status_reason_check/);
  });
});

describe("deleteClient", () => {
  it("is blocked when the client has an invoice, and removes nothing", async () => {
    const clientId = await makeClient(t.name("Has invoice"));
    const propertyId = await makeProperty(clientId);
    const invoiceId = await makeInvoice(clientId);

    await expect(deleteClient(clientId)).rejects.toThrow(/has invoices.*Past Client/);

    expect(await findRow("clients", clientId)).not.toBeNull();
    expect(await findRow("properties", propertyId)).not.toBeNull();
    expect(await findRow("invoices", invoiceId)).not.toBeNull();
  });

  it("removes the client with everything under them, and nobody else's rows", async () => {
    const clientId = await makeClient(t.name("Doomed"));
    const propertyId = await makeProperty(clientId);
    const jobId = await makeJob(clientId, { property_id: propertyId });
    const noteId = await makeNote(clientId);
    const jobNoteId = await makeNote(clientId, { job_id: jobId });
    const { agreementId, visitId } = await makeAgreement(clientId, { property_id: propertyId });
    await makeExtra(agreementId);

    const neighbourId = await makeClient(t.name("Neighbour"));
    const neighbourProperty = await makeProperty(neighbourId);
    const neighbourNote = await makeNote(neighbourId);

    expect(await expectRedirect(deleteClient(clientId))).toBe("/clients");

    for (const [table, id] of [
      ["clients", clientId],
      ["properties", propertyId],
      ["jobs", jobId],
      ["activity_logs", noteId],
      ["activity_logs", jobNoteId],
      ["service_agreements", agreementId],
      ["agreement_visits", visitId],
    ] as const) {
      expect(await findRow(table, id), `${table} ${id}`).toBeNull();
    }
    expect(await findRow("clients", neighbourId)).not.toBeNull();
    expect(await findRow("properties", neighbourProperty)).not.toBeNull();
    expect(await findRow("activity_logs", neighbourNote)).not.toBeNull();
  });
});

describe("properties", () => {
  it("updateProperty saves the address and instructions", async () => {
    const clientId = await makeClient(t.name("Prop edit"));
    const propertyId = await makeProperty(clientId);

    const url = await expectRedirect(
      updateProperty(propertyId, form({ address: "2 New Rd", site_instructions: "Gate code 1234" }))
    );

    expect(url).toBe(`/clients/${clientId}`);
    expect(await findRow("properties", propertyId)).toMatchObject({
      address: "2 New Rd",
      site_instructions: "Gate code 1234",
    });
  });

  it("deleteProperty is blocked while a job or an agreement uses it", async () => {
    const clientId = await makeClient(t.name("Prop used"));
    const jobProperty = await makeProperty(clientId, "Job St");
    const agreementProperty = await makeProperty(clientId, "Agreement St");
    await makeJob(clientId, { property_id: jobProperty });
    await makeAgreement(clientId, { property_id: agreementProperty });

    await expect(deleteProperty(jobProperty)).rejects.toThrow(/can't be deleted/);
    await expect(deleteProperty(agreementProperty)).rejects.toThrow(/can't be deleted/);
    expect(await findRow("properties", jobProperty)).not.toBeNull();
    expect(await findRow("properties", agreementProperty)).not.toBeNull();
  });

  it("deleteProperty removes an unused property only", async () => {
    const clientId = await makeClient(t.name("Prop free"));
    const propertyId = await makeProperty(clientId, "Gone St");
    const otherId = await makeProperty(clientId, "Stays St");

    expect(await expectRedirect(deleteProperty(propertyId))).toBe(`/clients/${clientId}`);

    expect(await findRow("properties", propertyId)).toBeNull();
    expect(await findRow("properties", otherId)).not.toBeNull();
  });
});

describe("jobs", () => {
  it("deleteJob is blocked by an invoice; the job and invoice survive", async () => {
    const clientId = await makeClient(t.name("Job invoiced"));
    const jobId = await makeJob(clientId);
    const invoiceId = await makeInvoice(clientId, { job_id: jobId });

    await expect(deleteJob(jobId)).rejects.toThrow(/has an invoice.*Archive/);

    expect(await findRow("jobs", jobId)).not.toBeNull();
    expect(await findRow("invoices", invoiceId)).toMatchObject({ job_id: jobId });
  });

  it("deleteJob keeps its notes on the client, so Last Contact doesn't change", async () => {
    const clientId = await makeClient(t.name("Job notes"));
    const jobId = await makeJob(clientId);
    const otherJobId = await makeJob(clientId);
    const noteId = await makeNote(clientId, { job_id: jobId, contact_date: "2026-11-01T15:00:00Z" });
    const before = await lastContact(clientId);

    expect(await expectRedirect(deleteJob(jobId))).toBe(`/clients/${clientId}`);

    expect(await findRow("jobs", jobId)).toBeNull();
    expect(await findRow("jobs", otherJobId)).not.toBeNull();
    expect(await findRow("activity_logs", noteId)).toMatchObject({ job_id: null, client_id: clientId });
    expect(await lastContact(clientId)).toBe(before);
  });

  it("archive hides a job; unarchive puts it back as completed", async () => {
    const clientId = await makeClient(t.name("Archive"));
    const jobId = await makeJob(clientId, { status: "invoiced" });

    await archiveJob(jobId);
    expect(await findRow("jobs", jobId)).toMatchObject({ status: "archived" });

    await unarchiveJob(jobId);
    expect(await findRow("jobs", jobId)).toMatchObject({ status: "completed" });
  });

  it("unarchive leaves a job that isn't archived alone", async () => {
    const clientId = await makeClient(t.name("Not archived"));
    const jobId = await makeJob(clientId, { status: "scheduled" });

    await unarchiveJob(jobId);

    expect(await findRow("jobs", jobId)).toMatchObject({ status: "scheduled" });
  });

  it("updateJob rejects an unknown status and changes nothing", async () => {
    const clientId = await makeClient(t.name("Bad status"));
    const jobId = await makeJob(clientId);

    await expect(updateJob(jobId, form({ title: "Renamed", status: "done" }))).rejects.toThrow(
      "Invalid project status"
    );
    expect(await findRow("jobs", jobId)).toMatchObject({ title: "Test job", status: "estimate" });
  });
});

describe("a project's property", () => {
  const fields = (clientId: string, propertyId: string) =>
    form({ title: "With property", client_id: clientId, property_id: propertyId, status: "estimate" });
  const jobsOf = async (clientId: string) =>
    (await supabase.from("jobs").select("property_id").eq("client_id", clientId)).data;

  it("accepts the client's own property, on create and update", async () => {
    const clientId = await makeClient(t.name("Own property"));
    const propertyId = await makeProperty(clientId);

    await expectRedirect(createJob(fields(clientId, propertyId)));
    expect(await jobsOf(clientId)).toEqual([{ property_id: propertyId }]);

    const jobId = await makeJob(clientId);
    await expectRedirect(updateJob(jobId, fields(clientId, propertyId)));
    expect(await findRow("jobs", jobId)).toMatchObject({ property_id: propertyId });
  });

  it("refuses another client's property, on create and update", async () => {
    const clientId = await makeClient(t.name("Property mine"));
    const otherProperty = await makeProperty(await makeClient(t.name("Property theirs")));

    await expect(createJob(fields(clientId, otherProperty))).rejects.toThrow("Choose one of this client's properties.");
    expect(await jobsOf(clientId)).toEqual([]);

    const jobId = await makeJob(clientId);
    await expect(updateJob(jobId, fields(clientId, otherProperty))).rejects.toThrow(
      "Choose one of this client's properties."
    );
    expect(await findRow("jobs", jobId)).toMatchObject({ title: "Test job", property_id: null });
  });
});

describe("deleteAgreement", () => {
  it("deletes an agreement with only planned visits, and its visits", async () => {
    const clientId = await makeClient(t.name("Agreement free"));
    const { agreementId, visitId } = await makeAgreement(clientId, { status: "draft" });
    const other = await makeAgreement(clientId);

    expect(await expectRedirect(deleteAgreement(agreementId))).toBe(`/clients/${clientId}`);

    expect(await findRow("service_agreements", agreementId)).toBeNull();
    expect(await findRow("agreement_visits", visitId)).toBeNull();
    expect(await findRow("service_agreements", other.agreementId)).not.toBeNull();
  });

  it("is blocked once a visit is done", async () => {
    const clientId = await makeClient(t.name("Agreement done"));
    const { agreementId, visitId } = await makeAgreement(clientId);
    await supabase.from("agreement_visits").update({ status: "done" }).eq("id", visitId);

    await expect(deleteAgreement(agreementId)).rejects.toThrow(/End it instead/);
    expect(await findRow("service_agreements", agreementId)).not.toBeNull();
  });

  it("is blocked once an extra is logged", async () => {
    const clientId = await makeClient(t.name("Agreement extra"));
    const { agreementId } = await makeAgreement(clientId);
    await makeExtra(agreementId);

    await expect(deleteAgreement(agreementId)).rejects.toThrow(/End it instead/);
    expect(await findRow("service_agreements", agreementId)).not.toBeNull();
  });
});
