import { describe, expect, it } from "vitest";
import { buildDocumentModel } from "./model";
import {
  ADDRESS,
  CLIENT,
  COMPANY,
  DEPOSIT_1061,
  ESTIMATE_1061,
  ESTIMATE_1061_LINES,
  INVOICE_1061,
  INVOICE_1061_LINES,
} from "./test-fixtures";

const estimate = (overrides = {}) =>
  buildDocumentModel({
    doc: { ...ESTIMATE_1061, ...overrides },
    lines: ESTIMATE_1061_LINES,
    payments: [],
    clientName: CLIENT,
    address: ADDRESS,
    company: COMPANY,
  });

const invoice = (payments = [DEPOSIT_1061]) =>
  buildDocumentModel({
    doc: INVOICE_1061,
    lines: INVOICE_1061_LINES,
    payments,
    clientName: CLIENT,
    address: ADDRESS,
    company: COMPANY,
  });

describe("buildDocumentModel: a maintenance invoice (no project)", () => {
  const build = (job_id: string | null) =>
    buildDocumentModel({
      doc: { ...INVOICE_1061, job_id },
      lines: INVOICE_1061_LINES,
      payments: [],
      clientName: CLIENT,
      address: ADDRESS,
      company: COMPANY,
    });

  it("says Pricing and Total, where a project invoice says Project", () => {
    expect(build(null).pricingHeading).toBe("Pricing");
    expect(build(null).pricingRows[0].label).toBe("Total");
    expect(build("job").pricingHeading).toBe("Project Pricing");
    expect(build("job").pricingRows[0].label).toBe("Total Project");
  });
});

describe("buildDocumentModel: the 1061 estimate", () => {
  it("has the V4 header facts and bill-to address", () => {
    const m = estimate();
    expect(m.heading).toBe("ESTIMATE");
    expect(m.billTo).toEqual({ name: CLIENT, lines: ["1 Cowrie Lane", "Wrightsville Beach, NC 28480"] });
    expect(m.facts).toEqual([
      { label: "ESTIMATE #:", value: "P1061" },
      { label: "DATE:", value: "Sep 15, 2026" },
      { label: "GOOD UNTIL:", value: "Sep 30, 2026" },
    ]);
  });

  it("prices the lines with no date column and the expected price", () => {
    const m = estimate();
    expect(m.showLineDates).toBe(false);
    expect(m.lines.map((l) => l.amount)).toEqual(["$3,200", "$2,600", "$360", "$705"]);
    expect(m.pricingRows).toEqual([{ label: "Expected Project Price", amount: "$6,865", emphasis: "total" }]);
  });

  it("summarises the allowance, range and deposit", () => {
    expect(estimate().estimateSummary).toEqual([
      { label: "Unforeseen Conditions Allowance", amount: "Up to $1,030" },
      { label: "Estimated Project Range", amount: "$6,865 to $7,895" },
      { label: "Deposit to Begin Work (Materials and Equipment Rental)", amount: "$3,305", emphasis: "due" },
    ]);
  });

  it("fills the wording with the estimate's numbers", () => {
    const m = estimate();
    expect(m.allowanceText).toContain("expected project price is $6,865");
    expect(m.allowanceText).toContain("up to a maximum of $1,030");
    expect(m.allowanceText).toContain("will not exceed $7,895");
    expect(m.paymentTerms).toContain("A $3,305 scheduling deposit");
    expect(m.paymentTerms).toContain("remaining base balance of $3,560");
    expect(m.approval).toBe("Once approved, please send the $3,305 deposit by Zelle to OceanOutdoorServices@gmail.com.");
    expect(m.paymentMethod).toBe("");
  });

  it("without an allowance or deposit, leaves out their rows and the allowance paragraph", () => {
    const m = estimate({ allowance_amount: null, deposit_amount: null });
    expect(m.estimateSummary).toEqual([]);
    expect(m.allowanceText).toBe("");
  });

  it("without a deposit, leaves out the deposit wording instead of asking for $0", () => {
    const m = estimate({ deposit_amount: null });
    expect(m.paymentTerms).toBe("The remaining base balance of $6,865 is due upon project completion.");
    expect(m.approval).toBe("");
    expect(`${m.paymentTerms} ${m.approval}`).not.toContain("$0");
  });

  it("shows subtotal and tax rows when taxed", () => {
    expect(estimate({ tax_rate: 0.07 }).pricingRows).toEqual([
      { label: "Subtotal", amount: "$6,865" },
      { label: "Tax (7%)", amount: "$480.55" },
      { label: "Expected Project Price", amount: "$7,345.55", emphasis: "total" },
    ]);
  });
});

describe("buildDocumentModel: the 1061 invoice", () => {
  it("subtracts the deposit paid: $7,465 minus $3,305 is $4,160 due", () => {
    const m = invoice();
    expect(m.heading).toBe("INVOICE");
    expect(m.showLineDates).toBe(true);
    expect(m.facts[2]).toEqual({ label: "DUE BY:", value: "Nov 5, 2026" });
    expect(m.pricingRows).toEqual([
      { label: "Total Project", amount: "$7,465", emphasis: "total" },
      { label: "Deposit Paid on 9/24/2026", amount: "Minus $3,305", emphasis: "total" },
      { label: "Amount Due For this Invoice", amount: "$4,160", emphasis: "due" },
    ]);
  });

  it("labels other payments as payments", () => {
    const m = invoice([{ payment_date: "2026-11-01", amount: 1000, is_deposit: false }]);
    expect(m.pricingRows[1]).toEqual({ label: "Payment on 11/1/2026", amount: "Minus $1,000", emphasis: "total" });
    expect(m.pricingRows[2].amount).toBe("$6,465");
  });

  it("shows the payment method line and no estimate sections", () => {
    const m = invoice();
    expect(m.paymentMethod).toBe("Zelle to OceanOutdoorServices@gmail.com");
    expect(m.estimateSummary).toEqual([]);
    expect(m.paymentTerms).toBe("");
    expect(m.approval).toBe("");
  });
});
