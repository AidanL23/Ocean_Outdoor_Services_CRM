import { describe, expect, it } from "vitest";
import {
  highestMaintenanceNumber,
  logoError,
  nextNumberError,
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

describe("highestMaintenanceNumber", () => {
  it("finds the highest M number and ignores the rest", () => {
    expect(highestMaintenanceNumber(["M11001", "P1087", "M11010", "12", "M11009", "Mx"])).toBe(11010);
  });

  it("is 0 when there are none", () => {
    expect(highestMaintenanceNumber(["P1087-2", "3"])).toBe(0);
  });
});

describe("nextNumberError", () => {
  it("accepts a number after the highest used", () => {
    expect(nextNumberError("project", "P", 1088, 1087)).toBeNull();
    expect(nextNumberError("project", "P", 1001, 0)).toBeNull();
  });

  it("rejects a number already used or lower", () => {
    expect(nextNumberError("project", "P", 1087, 1087)).toBe(
      "P1087 is already used, so the next project number must be 1088 or more."
    );
    expect(nextNumberError("maintenance invoice", "M", 11000, 11005)).toMatch(/11006 or more/);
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
