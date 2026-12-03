import { describe, expect, it } from "vitest";
import { formatCurrency, lineComputations } from "./calc";

describe("lineComputations", () => {
  it("qty × price with no discount", () => {
    expect(lineComputations({ qty: 1, unit_price: 100, discount_pct: 0 })).toEqual({
      pretaxGross: 100,
      discountAmount: 0,
      total: 100,
    });
  });

  it("applies a percentage discount", () => {
    expect(lineComputations({ qty: 2, unit_price: 50, discount_pct: 10 })).toEqual({
      pretaxGross: 100,
      discountAmount: 10,
      total: 90,
    });
  });

  it.each([
    ["zero qty", { qty: 0, unit_price: 80, discount_pct: 0 }],
    ["zero price", { qty: 3, unit_price: 0, discount_pct: 0 }],
    ["100% discount", { qty: 3, unit_price: 80, discount_pct: 100 }],
  ])("%s gives a total of 0", (_name, item) => {
    expect(lineComputations(item).total).toBe(0);
  });

  it("handles fractional quantities (e.g. 1.5 hours)", () => {
    const { total } = lineComputations({ qty: 1.5, unit_price: 60, discount_pct: 0 });
    expect(total).toBe(90);
  });
});

describe("formatCurrency", () => {
  it.each([
    [0, "$0.00"],
    [1234.5, "$1,234.50"],
    [1_000_000, "$1,000,000.00"],
    [-5, "-$5.00"],
  ])("%s → %s", (value, expected) => {
    expect(formatCurrency(value)).toBe(expected);
  });
});
