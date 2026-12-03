import { describe, expect, it } from "vitest";
import {
  billsMonth,
  isMonthKey,
  maintenanceLines,
  previousMonth,
  sharedAddress,
  type BillableAgreement,
} from "./maintenance";

/** 702 Orange St: flat monthly, Mar 3 to Oct 31 2026, 8 months at $146. */
const orange: BillableAgreement = {
  id: "a1",
  clientId: "c1",
  serviceType: "Lawn care",
  address: "702 Orange St, Wilmington, NC",
  billingType: "flat_monthly",
  status: "active",
  startDate: "2026-03-03",
  billingMonths: 8,
  monthlyPrice: 146,
  endedOn: null,
  visits: [{ id: "v1", date: "2026-10-13", status: "done", price: 65 }],
  extras: [
    { id: "e1", date: "2026-10-13", description: "Pet waste cleaning fee", price: 20 },
    { id: "e2", date: "2026-09-29", description: "Hedge trimming", price: 50 },
  ],
};

const perVisit: BillableAgreement = {
  ...orange,
  id: "a2",
  billingType: "per_visit",
  billingMonths: null,
  monthlyPrice: null,
  visits: [
    { id: "v2", date: "2026-10-20", status: "done", price: 65 },
    { id: "v3", date: "2026-10-06", status: "done", price: 70 },
    { id: "v4", date: "2026-10-13", status: "skipped", price: 65 },
    { id: "v5", date: "2026-10-27", status: "planned", price: 65 },
  ],
  extras: [],
};

const lines = (a: BillableAgreement[], month = "2026-10", today = "2026-11-02") =>
  maintenanceLines(a, month, today).get("c1") ?? [];

describe("billsMonth", () => {
  it("bills the first 8 calendar months from the start month", () => {
    const billed = ["02", "03", "10", "11"].map((m) => billsMonth(orange, `2026-${m}`));
    expect(billed).toEqual([false, true, true, false]);
  });

  it("carries on across a year end", () => {
    const winter = { ...orange, startDate: "2026-11-01", billingMonths: 3 };
    expect(billsMonth(winter, "2027-01")).toBe(true);
    expect(billsMonth(winter, "2027-02")).toBe(false);
  });

  it("stops after the month an agreement ended in", () => {
    const ended = { ...orange, status: "ended", endedOn: "2026-06-15" };
    expect(billsMonth(ended, "2026-06")).toBe(true);
    expect(billsMonth(ended, "2026-07")).toBe(false);
  });

  it("never charges a per-visit agreement by the month", () => {
    expect(billsMonth(perVisit, "2026-10")).toBe(false);
  });
});

describe("maintenanceLines", () => {
  it("drafts October for Orange St: $146 plus October's extra, not its done visit", () => {
    expect(lines([orange])).toEqual([
      {
        agreement_id: "a1",
        visit_id: null,
        extra_id: null,
        line_date: null,
        description: "Lawn care - October 2026",
        price: 146,
      },
      {
        agreement_id: null,
        visit_id: null,
        extra_id: "e1",
        line_date: "2026-10-13",
        description: "Pet waste cleaning fee",
        price: 20,
      },
    ]);
  });

  it("bills a per-visit agreement's done visits only, oldest first, at their own price", () => {
    expect(lines([perVisit]).map((l) => [l.visit_id, l.price])).toEqual([
      ["v3", 70],
      ["v2", 65],
    ]);
  });

  it("leaves out an extra dated after today", () => {
    expect(lines([orange], "2026-10", "2026-10-12").map((l) => l.extra_id)).toEqual([null]);
  });

  it("bills nothing for a draft agreement, and leaves out a client with nothing", () => {
    expect(maintenanceLines([{ ...orange, status: "draft" }], "2026-10", "2026-11-02").size).toBe(0);
    expect(maintenanceLines([orange], "2026-12", "2027-01-02").size).toBe(0);
  });

  it("still bills extras on an ended agreement", () => {
    const ended = { ...orange, status: "ended", endedOn: "2026-09-30" };
    expect(lines([ended]).map((l) => l.extra_id)).toEqual(["e1"]);
  });

  it("names the property only when a client's agreements cover more than one", () => {
    const other = { ...orange, id: "a3", address: "1 Cowrie Lane, Wrightsville Beach, NC", extras: [] };
    expect(lines([orange, other]).map((l) => l.description)).toContain("Lawn care - October 2026 (1 Cowrie Lane)");
  });
});

describe("addresses", () => {
  it("ignores agreements with nothing to bill when deciding to name the property", () => {
    const old = { ...orange, id: "a4", status: "ended", endedOn: "2026-05-01", address: "9 Elm St", extras: [] };
    expect(lines([orange, old])[0].description).toBe("Lawn care - October 2026");
  });

  it("addresses an invoice to the property its lines share", () => {
    expect(sharedAddress(["702 Orange St", "702 Orange St"])).toBe("702 Orange St");
    expect(sharedAddress(["702 Orange St", "9 Elm St"])).toBeNull();
    expect(sharedAddress(["702 Orange St", null])).toBeNull();
    expect(sharedAddress([])).toBeNull();
  });
});

describe("months", () => {
  it("reads a month field", () => {
    expect(isMonthKey("2026-10")).toBe(true);
    expect(isMonthKey("2026-13")).toBe(false);
    expect(isMonthKey("")).toBe(false);
  });

  it("finds the previous month, across a year end", () => {
    expect(previousMonth("2026-11-02")).toBe("2026-10");
    expect(previousMonth("2027-01-31")).toBe("2026-12");
  });
});
