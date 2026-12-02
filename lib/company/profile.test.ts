import { describe, expect, it } from "vitest";
import {
  documentSettingsChanges,
  logoError,
  parseCompanyProfileForm,
  parseDocumentSettingsForm,
} from "./profile";

const form = (fields: Record<string, string>) => ({ get: (name: string) => fields[name] ?? null });

describe("parseCompanyProfileForm", () => {
  const good = {
    company_name: "  Acme Outdoor  ",
    company_address: "  12 Main St \n\n  Town, NJ 08000  \n",
    company_phone: " 555-0100 ",
    company_email: "office@acme.test",
    sender_email: "",
    payment_instructions: " Checks payable to Acme ",
  };

  it("trims fields and drops blank address lines", () => {
    expect(parseCompanyProfileForm(form(good))).toEqual({
      ok: true,
      value: {
        company_name: "Acme Outdoor",
        company_address: "12 Main St\nTown, NJ 08000",
        company_phone: "555-0100",
        company_email: "office@acme.test",
        sender_email: "",
        payment_instructions: "Checks payable to Acme",
      },
    });
  });

  it("needs a company name", () => {
    expect(parseCompanyProfileForm(form({ ...good, company_name: " " }))).toEqual({
      ok: false,
      error: "Enter the company name.",
    });
  });

  it.each([
    ["company_email", "office@acme", /company email/],
    ["company_email", "a b@acme.test", /company email/],
    ["sender_email", "acme.test", /sender email/],
  ])("rejects %s %j", (name, value, error) => {
    const result = parseCompanyProfileForm(form({ ...good, [name]: value }));
    expect(result).toMatchObject({ ok: false, error: expect.stringMatching(error) });
  });

  it("allows blank optional fields", () => {
    expect(parseCompanyProfileForm(form({ company_name: "Acme" }))).toMatchObject({
      ok: true,
      value: { company_address: "", company_email: "", sender_email: "" },
    });
  });
});

describe("parseDocumentSettingsForm", () => {
  const good = {
    default_tax_rate: "0.0625",
    estimate_valid_days: "15",
    invoice_due_days: "10",
    next_project_number: "1087",
    next_maintenance_number: "11001",
  };

  it("parses the settings", () => {
    expect(parseDocumentSettingsForm(form(good))).toEqual({
      ok: true,
      value: {
        default_tax_rate: 0.0625,
        estimate_valid_days: 15,
        invoice_due_days: 10,
        next_project_number: 1087,
        next_maintenance_number: 11001,
      },
    });
  });

  it("allows 0% tax and 0 days", () => {
    const result = parseDocumentSettingsForm(
      form({ ...good, default_tax_rate: "0", estimate_valid_days: "0", invoice_due_days: "0" })
    );
    expect(result).toMatchObject({ ok: true, value: { default_tax_rate: 0, invoice_due_days: 0 } });
  });

  it.each([
    ["default_tax_rate", "", /tax rate/],
    ["default_tax_rate", "7", /tax rate/],
    ["default_tax_rate", "-0.1", /tax rate/],
    ["estimate_valid_days", "1.5", /estimate is valid/],
    ["estimate_valid_days", "366", /estimate is valid/],
    ["invoice_due_days", "", /invoice is due/],
    ["next_project_number", "0", /next project number/],
    ["next_project_number", "P1087", /next project number/],
    ["next_maintenance_number", "", /next maintenance/],
    ["next_maintenance_number", "1e5", /next maintenance/],
  ])("rejects %s %j", (name, value, error) => {
    const result = parseDocumentSettingsForm(form({ ...good, [name]: value }));
    expect(result).toMatchObject({ ok: false, error: expect.stringMatching(error) });
  });
});

describe("documentSettingsChanges", () => {
  const settings = {
    default_tax_rate: 0.07,
    estimate_valid_days: 15,
    invoice_due_days: 10,
    next_project_number: 1087,
    next_maintenance_number: 11001,
  };
  const defaults = { default_tax_rate: 0.07, estimate_valid_days: 15, invoice_due_days: 10 };

  it("leaves out next numbers that weren't changed on the form", () => {
    const loaded = form({ loaded_next_project_number: "1087", loaded_next_maintenance_number: "11001" });
    expect(documentSettingsChanges(settings, loaded)).toEqual(defaults);
  });

  it("keeps a next number that was changed", () => {
    const loaded = form({ loaded_next_project_number: "1001", loaded_next_maintenance_number: "11001" });
    expect(documentSettingsChanges(settings, loaded)).toEqual({ ...defaults, next_project_number: 1087 });
  });

  it("keeps both when the form doesn't say what was loaded", () => {
    expect(documentSettingsChanges(settings, form({}))).toEqual(settings);
  });
});

describe("logoError", () => {
  it("accepts PNG, JPEG and WebP up to 2 MB", () => {
    expect(logoError({ type: "image/png", size: 1000 })).toBeNull();
    expect(logoError({ type: "image/jpeg", size: 2 * 1024 * 1024 })).toBeNull();
    expect(logoError({ type: "image/webp", size: 1 })).toBeNull();
  });

  it("rejects an empty file, other types and big files", () => {
    expect(logoError({ type: "", size: 0 })).toMatch(/Choose/);
    expect(logoError({ type: "image/svg+xml", size: 100 })).toMatch(/PNG, JPEG or WebP/);
    expect(logoError({ type: "image/png", size: 2 * 1024 * 1024 + 1 })).toMatch(/2 MB/);
  });
});
