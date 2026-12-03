import { describe, expect, it } from "vitest";
import {
  INVOICE_STATUSES,
  invoiceStatusChangeError,
  invoiceStatusLabel,
  isInvoiceLocked,
  isInvoiceStatus,
  needsStatusReason,
} from "./status";

describe("invoice statuses", () => {
  it("matches the database CHECK list", () => {
    expect(INVOICE_STATUSES.map((s) => s.value)).toEqual(["draft", "unpaid", "paid", "void", "uncollectible"]);
  });

  it("recognises only known statuses (G4)", () => {
    expect(isInvoiceStatus("void")).toBe(true);
    expect(isInvoiceStatus("Void")).toBe(false);
    expect(isInvoiceStatus("deleted")).toBe(false);
    expect(isInvoiceStatus(null)).toBe(false);
  });

  it("labels statuses, falling back to the raw value", () => {
    expect(invoiceStatusLabel("uncollectible")).toBe("Uncollectible");
    expect(invoiceStatusLabel("weird")).toBe("weird");
  });

  it("needs a reason for void and uncollectible only", () => {
    expect(needsStatusReason("void")).toBe(true);
    expect(needsStatusReason("uncollectible")).toBe(true);
    expect(needsStatusReason("paid")).toBe(false);
    expect(needsStatusReason("unpaid")).toBe(false);
  });

  it("locks only void invoices", () => {
    expect(isInvoiceLocked("void")).toBe(true);
    expect(isInvoiceLocked("uncollectible")).toBe(false);
    expect(isInvoiceLocked("paid")).toBe(false);
  });
});

describe("invoiceStatusChangeError", () => {
  it.each([
    ["unpaid", "paid"],
    ["unpaid", "void"],
    ["unpaid", "uncollectible"],
    ["paid", "unpaid"],
    ["uncollectible", "unpaid"],
    ["uncollectible", "paid"],
    ["uncollectible", "void"],
  ])("allows %s → %s", (from, to) => {
    expect(invoiceStatusChangeError(from, to)).toBeNull();
  });

  it.each(["unpaid", "paid", "uncollectible"])("void is final: void → %s is refused", (to) => {
    expect(invoiceStatusChangeError("void", to)).toMatch(/void, so it can't be changed/);
  });

  it("refuses voiding a paid invoice", () => {
    expect(invoiceStatusChangeError("paid", "void")).toMatch(/Mark it unpaid first/);
  });

  it("refuses uncollectible except from unpaid", () => {
    expect(invoiceStatusChangeError("paid", "uncollectible")).toMatch(/Only an unpaid invoice/);
  });

  it("refuses a change to the same status", () => {
    expect(invoiceStatusChangeError("paid", "paid")).toMatch(/already paid/);
  });

  it("changes nothing from or to a draft", () => {
    expect(invoiceStatusChangeError("draft", "paid")).toMatch(/Finalise it first/);
    expect(invoiceStatusChangeError("unpaid", "draft")).toMatch(/can't go back to a draft/);
  });

  it("refuses an unknown status", () => {
    expect(invoiceStatusChangeError("unpaid", "deleted")).toBe("Unknown invoice status.");
    expect(invoiceStatusChangeError("unpaid", undefined)).toBe("Unknown invoice status.");
  });
});
