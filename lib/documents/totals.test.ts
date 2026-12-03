import { describe, expect, it } from "vitest";
import { documentTotals, formatMoney, formatTaxRate, roundCents } from "./totals";

const lump = (amount: number) => ({ qty: 1, unit_price: amount, discount_pct: 0 });

describe("documentTotals", () => {
  it("works out the 1061 estimate: $6,865 expected, up to $7,895, $3,560 balance", () => {
    const totals = documentTotals({
      lines: [lump(3200), lump(2600), lump(360), lump(705)],
      taxRate: 0,
      allowance: 1030,
      deposit: 3305,
    });
    expect(totals).toMatchObject({ subtotal: 6865, tax: 0, total: 6865, maxPrice: 7895, balance: 3560 });
  });

  it("works out the 1061 invoice: $7,465 less the $3,305 deposit is $4,160 due", () => {
    const totals = documentTotals({
      lines: [lump(3200), lump(2600), lump(360), lump(705), lump(600)],
      taxRate: 0,
      payments: [{ amount: 3305 }],
    });
    expect(totals).toMatchObject({ total: 7465, paid: 3305, amountDue: 4160 });
  });

  it("adds tax, and applies quantity, unit price and discount per line", () => {
    const totals = documentTotals({ lines: [{ qty: 2, unit_price: 50, discount_pct: 10 }, lump(10)], taxRate: 0.07 });
    expect(totals).toMatchObject({ subtotal: 100, tax: 7, total: 107, amountDue: 107 });
  });

  it("rounds to cents so prices like 0.1 + 0.2 add up cleanly", () => {
    expect(documentTotals({ lines: [lump(0.1), lump(0.2)], taxRate: 0 }).total).toBe(0.3);
    expect(roundCents(1.005)).toBe(1.01);
  });

  // Gap G1 (docs/test-plan.md), fixed in Phase 6a: each line is rounded to cents before
  // the lines are added up, so the line totals on the document add up to its total.
  it("G1: printed line totals add up to the printed total", () => {
    const item = { qty: 1, unit_price: 12.5, discount_pct: 1 }; // 12.375 → $12.38
    const lineTotal = documentTotals({ lines: [item], taxRate: 0 }).total;
    expect(lineTotal).toBe(12.38);
    expect(documentTotals({ lines: [item, item, item], taxRate: 0 }).total).toBe(37.14);
  });

  it("with no allowance or deposit, the most and the balance are the total", () => {
    const totals = documentTotals({ lines: [lump(500)], taxRate: 0 });
    expect(totals).toMatchObject({ maxPrice: 500, balance: 500, paid: 0, amountDue: 500 });
  });
});

describe("formatMoney", () => {
  it("shows whole dollars without cents, as on the V4 documents", () => {
    expect(formatMoney(3200)).toBe("$3,200");
    expect(formatMoney(0)).toBe("$0");
  });

  it("shows cents when there are any", () => {
    expect(formatMoney(3200.5)).toBe("$3,200.50");
    expect(formatMoney(0.3)).toBe("$0.30");
  });
});

describe("formatTaxRate", () => {
  it("shows a fraction as a percentage", () => {
    expect(formatTaxRate(0.07)).toBe("7%");
    expect(formatTaxRate(0.0675)).toBe("6.75%");
  });
});
