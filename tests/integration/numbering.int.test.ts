// Phase 5: company settings and P/M numbering (docs/test-plan.md section 6). Needs migrations 006, 007, 010 and 012.
import { describe, expect, it } from "vitest";
import { changeInvoiceStatus, createInvoice, finaliseInvoice } from "@/app/invoices/actions";
import { removeLogo, saveAccentColour, saveCompanyProfile, saveDocumentSettings, uploadLogo } from "@/app/settings/actions";
import { getBranding, getCompanySettings } from "@/lib/settings";
import { supabase } from "@/lib/supabase/server";
import { expectRedirect, setupTestData } from "./helpers";
import { findRow, form, makeClient, makeInvoice, makeJob, makeLineItem } from "./fixtures";

const t = setupTestData();
const noPrev = { error: null, saved: false };

async function projectNumber(jobId: string): Promise<number> {
  return (await findRow("jobs", jobId))!.project_number as number;
}

/** null while a maintenance invoice is a draft. */
async function invoiceNumber(invoiceId: string): Promise<string> {
  return (await findRow("invoices", invoiceId))!.number as string;
}

/** Creates an invoice through the app, as the New Invoice form does. */
async function createdInvoice(clientId: string, jobId = ""): Promise<string> {
  const url = await expectRedirect(
    createInvoice({ error: null }, form({ client_id: clientId, job_id: jobId }))
  );
  return url.split("/")[2];
}

/** A maintenance invoice made through the app and finalised, so it has its M number. */
async function finalisedInvoice(clientId: string): Promise<string> {
  const id = await createdInvoice(clientId);
  await makeLineItem(id);
  expect((await finaliseInvoice(id)).error).toBeNull();
  return id;
}

describe("project numbers", () => {
  it("numbers new projects one after another and moves the next number on", async () => {
    const clientId = await makeClient(t.name("Project numbers"));
    const first = await projectNumber(await makeJob(clientId));
    const second = await projectNumber(await makeJob(clientId));

    expect(second).toBe(first + 1);
    expect((await getCompanySettings()).next_project_number).toBe(second + 1);
  });

  it("keeps a number given on insert (an import) and moves the next number past it", async () => {
    const clientId = await makeClient(t.name("Project import"));
    const imported = (await getCompanySettings()).next_project_number + 5;
    const { error } = await supabase
      .from("jobs")
      .insert({ client_id: clientId, title: "Imported", project_number: imported });
    expect(error).toBeNull();

    expect((await getCompanySettings()).next_project_number).toBe(imported + 1);
    expect(await projectNumber(await makeJob(clientId))).toBe(imported + 1);
  });

  it("never changes a project's number", async () => {
    const clientId = await makeClient(t.name("Project number fixed"));
    const jobId = await makeJob(clientId);
    const { error } = await supabase.from("jobs").update({ project_number: 1 }).eq("id", jobId);
    expect(error?.message).toMatch(/can't be changed/);
  });
});

describe("invoice numbers", () => {
  it("numbers a project's invoices after it: P1087, P1087-2, P1087-3, a void one included", async () => {
    const clientId = await makeClient(t.name("Project invoices"));
    const jobId = await makeJob(clientId);
    const p = `P${await projectNumber(jobId)}`;

    const first = await createdInvoice(clientId, jobId);
    expect(await invoiceNumber(first)).toBe(p);

    // A void invoice keeps its number, so the next one doesn't reuse it.
    await changeInvoiceStatus(first, { error: null }, form({ status: "void", status_reason: "Mistake", status_date: "2026-12-02" }));
    expect(await invoiceNumber(await createdInvoice(clientId, jobId))).toBe(`${p}-2`);
    expect(await invoiceNumber(await createdInvoice(clientId, jobId))).toBe(`${p}-3`);
  });

  it("gives an invoice with no project the next M number when it is finalised, not before", async () => {
    const clientId = await makeClient(t.name("Maintenance invoices"));
    const next = (await getCompanySettings()).next_maintenance_number;

    expect(await invoiceNumber(await createdInvoice(clientId))).toBeNull();
    expect((await getCompanySettings()).next_maintenance_number).toBe(next);
    expect(await invoiceNumber(await finalisedInvoice(clientId))).toBe(`M${next}`);
    expect(await invoiceNumber(await finalisedInvoice(clientId))).toBe(`M${next + 1}`);
    expect((await getCompanySettings()).next_maintenance_number).toBe(next + 2);
  });

  it("keeps an M number given on insert (an import) and moves the next number past it", async () => {
    const clientId = await makeClient(t.name("Maintenance import"));
    const imported = (await getCompanySettings()).next_maintenance_number + 3;
    const { error } = await supabase.from("invoices").insert({ client_id: clientId, number: `M${imported}` });
    expect(error).toBeNull();

    expect(await invoiceNumber(await finalisedInvoice(clientId))).toBe(`M${imported + 1}`);
  });

  it("never changes an invoice's number, client or project", async () => {
    const clientId = await makeClient(t.name("Invoice fixed"));
    const otherId = await makeClient(t.name("Invoice fixed other"));
    const jobId = await makeJob(clientId);
    const invoiceId = await makeInvoice(clientId);

    for (const change of [{ number: "P1" }, { client_id: otherId }, { job_id: jobId }]) {
      const { error } = await supabase.from("invoices").update(change).eq("id", invoiceId);
      expect(error?.message).toMatch(/can't be changed/);
    }
    expect(await findRow("invoices", invoiceId)).toMatchObject({ client_id: clientId, job_id: null });
  });
});

describe("settings", () => {
  function documentForm(s: Awaited<ReturnType<typeof getCompanySettings>>, changes: Record<string, string> = {}) {
    return form({
      default_tax_rate: String(s.default_tax_rate),
      estimate_valid_days: String(s.estimate_valid_days),
      invoice_due_days: String(s.invoice_due_days),
      next_project_number: String(s.next_project_number),
      next_maintenance_number: String(s.next_maintenance_number),
      ...changes,
    });
  }

  it("won't set a next number back to one already used", async () => {
    const clientId = await makeClient(t.name("Next numbers"));
    const used = await projectNumber(await makeJob(clientId));
    const usedM = Number((await invoiceNumber(await finalisedInvoice(clientId))).slice(1));
    const settings = await getCompanySettings();

    const project = await saveDocumentSettings(noPrev, documentForm(settings, { next_project_number: String(used) }));
    expect(project.error).toMatch(/^P\d+ is already used, so the next project number must be \d+ or more\.$/);

    const maintenance = await saveDocumentSettings(noPrev, documentForm(settings, { next_maintenance_number: String(usedM) }));
    expect(maintenance.error).toMatch(/^M\d+ is already used/);

    expect(await getCompanySettings()).toEqual(settings);
    expect(await saveDocumentSettings(noPrev, documentForm(settings))).toEqual({ error: null, saved: true });
  });

  it("refuses a used next number in the database too (migration 007)", async () => {
    const clientId = await makeClient(t.name("Next numbers in the database"));
    const usedM = Number((await invoiceNumber(await finalisedInvoice(clientId))).slice(1));

    const { error } = await supabase.from("app_settings").update({ next_maintenance_number: usedM }).eq("id", true);
    expect(error?.message).toBe(
      `M${usedM} is already used, so the next maintenance invoice number must be ${usedM + 1} or more.`
    );
  });

  it("doesn't move a next number back from a form left open while numbers were used", async () => {
    const clientId = await makeClient(t.name("Stale settings form"));
    const loaded = await getCompanySettings();
    await makeJob(clientId);
    await finalisedInvoice(clientId);
    const now = await getCompanySettings();

    // The form still shows the numbers it was loaded with; only the other fields are saved.
    const stale = documentForm(loaded, {
      loaded_next_project_number: String(loaded.next_project_number),
      loaded_next_maintenance_number: String(loaded.next_maintenance_number),
    });
    expect(await saveDocumentSettings(noPrev, stale)).toEqual({ error: null, saved: true });
    expect(await getCompanySettings()).toEqual(now);
  });

  it("saves the company profile, which the header shows", async () => {
    const before = await getCompanySettings();
    try {
      const result = await saveCompanyProfile(
        noPrev,
        form({ company_name: `${t.name("Company")}`, company_address: "1 Test St\nTown", company_email: "a@b.test" })
      );
      expect(result).toEqual({ error: null, saved: true });
      expect((await getBranding()).name).toBe(t.name("Company"));
      expect(await getCompanySettings()).toMatchObject({ company_address: "1 Test St\nTown", company_email: "a@b.test" });
    } finally {
      // Put the test project's profile back as it was.
      const { company_name, company_address, company_phone, company_email, sender_email, payment_instructions } = before;
      await supabase
        .from("app_settings")
        .update({ company_name, company_address, company_phone, company_email, sender_email, payment_instructions })
        .eq("id", true);
    }
  });

  it("saves the company colour, and refuses one that's too pale or not a colour", async () => {
    const before = (await getBranding()).accent;
    try {
      expect(await saveAccentColour(noPrev, form({ accent_color: " #4567E4 " }))).toEqual({ error: null, saved: true });
      expect((await getBranding()).accent).toBe("#4567e4");
      expect((await getCompanySettings()).accent_color).toBe("#4567e4");

      expect((await saveAccentColour(noPrev, form({ accent_color: "#38bdf8" }))).error).toMatch(/Too pale/);
      expect((await saveAccentColour(noPrev, form({ accent_color: "blue" }))).error).toMatch(/Enter a colour/);
      // The database refuses anything that isn't a hex colour too (migration 012).
      const { error } = await supabase.from("app_settings").update({ accent_color: "red;}" }).eq("id", true);
      expect(error?.message).toContain("app_settings_accent_color_check");
      expect((await getBranding()).accent).toBe("#4567e4");
    } finally {
      await supabase.from("app_settings").update({ accent_color: before }).eq("id", true);
    }
  });

  it("uploads a logo to the private bucket, and removing it deletes the file", async () => {
    // A 1x1 PNG.
    const png = Buffer.from(
      "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
      "base64"
    );
    const logo = new File([png], "logo.png", { type: "image/png" });
    const data = new FormData();
    data.set("logo", logo);

    expect(await uploadLogo(noPrev, data)).toEqual({ error: null, saved: true });
    const { logoPath } = await getBranding();
    expect(logoPath).toMatch(/^logo-.+\.png$/);
    const { data: file } = await supabase.storage.from("branding").download(logoPath!);
    expect(file?.size).toBe(png.length);

    await removeLogo();
    expect((await getBranding()).logoPath).toBeNull();
    const { data: gone } = await supabase.storage.from("branding").list("", { search: logoPath! });
    expect(gone).toEqual([]);
  });

  it("refuses a logo that isn't a PNG, JPEG or WebP", async () => {
    const data = new FormData();
    data.set("logo", new File(["<svg/>"], "logo.svg", { type: "image/svg+xml" }));
    expect((await uploadLogo(noPrev, data)).error).toMatch(/PNG, JPEG or WebP/);
  });
});
