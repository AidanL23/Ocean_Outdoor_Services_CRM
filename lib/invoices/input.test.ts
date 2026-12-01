import { describe, expect, it } from "vitest";
import { parseInvoiceHeaderForm, parseLineItemForm, parseStatusChangeForm } from "./input";

const form = (fields: Record<string, string>) => ({ get: (name: string) => fields[name] ?? null });

describe("parseInvoiceHeaderForm", () => {
  const good = {
    client_id: "c1",
    job_id: "j1",
    invoice_date: "2026-11-30",
    due_date: "2026-12-10",
    tax_rate: "0.07",
    message: "  Thanks!  ",
  };

  it("parses a full header", () => {
    expect(parseInvoiceHeaderForm(form(good))).toEqual({
      ok: true,
      value: {
        client_id: "c1",
        job_id: "j1",
        invoice_date: "2026-11-30",
        due_date: "2026-12-10",
        tax_rate: 0.07,
        message: "Thanks!",
      },
    });
  });

  it("treats blank job, due date and message as none", () => {
    const result = parseInvoiceHeaderForm(form({ ...good, job_id: "", due_date: "", message: " " }));
    expect(result).toMatchObject({ ok: true, value: { job_id: null, due_date: null, message: null } });
  });

  it("allows a due date on the invoice date, and a zero tax rate", () => {
    const result = parseInvoiceHeaderForm(form({ ...good, due_date: good.invoice_date, tax_rate: "0" }));
    expect(result).toMatchObject({ ok: true, value: { tax_rate: 0 } });
  });

  it.each([
    ["no client", { client_id: "" }, /Choose a client/],
    ["no invoice date", { invoice_date: "" }, /invoice date/],
    ["impossible invoice date", { invoice_date: "2026-02-30" }, /invoice date/],
    ["bad due date", { due_date: "next week" }, /valid due date/],
    ["due before invoice date", { due_date: "2026-11-29" }, /can't be before/],
    ["blank tax rate (G2)", { tax_rate: "" }, /tax rate/],
    ["tax rate as a percent", { tax_rate: "7" }, /tax rate/],
    ["negative tax rate", { tax_rate: "-0.07" }, /tax rate/],
    ["non-numeric tax rate", { tax_rate: "abc" }, /tax rate/],
  ])("rejects %s", (_label, change, message) => {
    const result = parseInvoiceHeaderForm(form({ ...good, ...change }));
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error).toMatch(message);
  });
});

describe("parseLineItemForm", () => {
  const good = {
    line_date: "2026-11-30",
    description: " Mulch ",
    action: "Material",
    qty: "3",
    unit_price: "19.99",
    discount_pct: "10",
  };

  it("parses a full line", () => {
    expect(parseLineItemForm(form(good))).toEqual({
      ok: true,
      value: {
        line_date: "2026-11-30",
        description: "Mulch",
        action: "Material",
        qty: 3,
        unit_price: 19.99,
        discount_pct: 10,
      },
    });
  });

  it("allows a blank date and action, a blank discount (0), fractional qty and a $0 price", () => {
    const result = parseLineItemForm(
      form({ ...good, line_date: "", action: "", discount_pct: "", qty: "1.5", unit_price: "0" })
    );
    expect(result).toMatchObject({
      ok: true,
      value: { line_date: null, action: null, discount_pct: 0, qty: 1.5, unit_price: 0 },
    });
  });

  it("accepts a price with $ and commas, and a 100% discount", () => {
    const result = parseLineItemForm(form({ ...good, unit_price: "$1,170.50", discount_pct: "100" }));
    expect(result).toMatchObject({ ok: true, value: { unit_price: 1170.5, discount_pct: 100 } });
  });

  it.each([
    ["no description", { description: "  " }, /description/],
    ["bad date", { line_date: "2026-13-01" }, /valid date/],
    ["zero qty", { qty: "0" }, /quantity/],
    ["negative qty", { qty: "-1" }, /quantity/],
    ["blank qty", { qty: "" }, /quantity/],
    ["non-numeric qty (NaN)", { qty: "two" }, /quantity/],
    ["negative price", { unit_price: "-5" }, /unit price/],
    ["blank price", { unit_price: "" }, /unit price/],
    ["price with 3 decimals", { unit_price: "1.999" }, /unit price/],
    ["discount over 100", { discount_pct: "101" }, /discount/],
    ["negative discount", { discount_pct: "-5" }, /discount/],
  ])("rejects %s (G3)", (_label, change, message) => {
    const result = parseLineItemForm(form({ ...good, ...change }));
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error).toMatch(message);
  });
});

describe("parseStatusChangeForm", () => {
  it("marks paid and clears any reason", () => {
    expect(
      parseStatusChangeForm(form({ status: "paid", status_reason: "x", status_date: "2026-11-30" }), "uncollectible")
    ).toEqual({ ok: true, value: { status: "paid", status_reason: null, status_date: null } });
  });

  it("voids with a reason and date", () => {
    expect(
      parseStatusChangeForm(
        form({ status: "void", status_reason: " Duplicate of #12 ", status_date: "2026-11-30" }),
        "unpaid"
      )
    ).toEqual({
      ok: true,
      value: { status: "void", status_reason: "Duplicate of #12", status_date: "2026-11-30" },
    });
  });

  it("needs a reason and a date for void and uncollectible", () => {
    expect(
      parseStatusChangeForm(form({ status: "uncollectible", status_date: "2026-11-30" }), "unpaid")
    ).toEqual({ ok: false, error: "Enter a reason." });
    expect(
      parseStatusChangeForm(form({ status: "void", status_reason: "x", status_date: "" }), "unpaid")
    ).toEqual({ ok: false, error: "Enter a date." });
  });

  it("applies the change rules", () => {
    expect(parseStatusChangeForm(form({ status: "unpaid" }), "void")).toMatchObject({ ok: false });
    expect(parseStatusChangeForm(form({ status: "bogus" }), "unpaid")).toEqual({
      ok: false,
      error: "Unknown invoice status.",
    });
  });
});
