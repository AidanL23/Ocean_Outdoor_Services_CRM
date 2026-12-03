import { describe, expect, it } from "vitest";
import { isVisitStatus } from "./constants";
import {
  canDeleteAgreement,
  checkVisitStatus,
  groupVisitsAndExtras,
  parseExtraForm,
  parseVisitForm,
  removedAttachedVisits,
} from "./visits";

function form(fields: Record<string, string>) {
  const fd = new FormData();
  for (const [k, v] of Object.entries(fields)) fd.set(k, v);
  return fd;
}

// 702 Orange St's 2026 season.
const TERM = { startDate: "2026-03-03", endDate: "2026-10-31" };
const OUTSIDE =
  "Pick a date from Mar 3, 2026 to Oct 31, 2026 (the agreement's dates). To go past them, edit the agreement first.";

describe("isVisitStatus", () => {
  it.each(["planned", "done", "skipped"])("accepts %s", (s) => expect(isVisitStatus(s)).toBe(true));
  it.each(["", "Done", "cancelled", null])("rejects %s", (s) => expect(isVisitStatus(s)).toBe(false));
});

describe("parseVisitForm", () => {
  it("reads a date and notes", () => {
    expect(parseVisitForm(form({ visit_date: "2026-03-05", notes: " Rain on Tuesday " }), TERM)).toEqual({
      ok: true,
      value: { visit_date: "2026-03-05", notes: "Rain on Tuesday" },
    });
  });

  it("blank notes are null", () => {
    const result = parseVisitForm(form({ visit_date: "2026-03-05", notes: "  " }), TERM);
    expect(result.ok && result.value.notes).toBeNull();
  });

  it.each(["", "2026-02-30", "03/05/2026"])("rejects date %s", (date) => {
    expect(parseVisitForm(form({ visit_date: date }), TERM)).toEqual({ ok: false, error: "Enter a date." });
  });

  it("keeps the date within the agreement's term, ends included", () => {
    expect(parseVisitForm(form({ visit_date: "2026-03-03" }), TERM).ok).toBe(true);
    expect(parseVisitForm(form({ visit_date: "2026-10-31" }), TERM).ok).toBe(true);
    expect(parseVisitForm(form({ visit_date: "2026-11-02" }), TERM)).toEqual({ ok: false, error: OUTSIDE });
    expect(parseVisitForm(form({ visit_date: "2026-03-02" }), TERM)).toEqual({ ok: false, error: OUTSIDE });
  });
});

describe("checkVisitStatus", () => {
  const today = "2026-06-15";

  it("any status for a visit up to today", () => {
    for (const status of ["planned", "done", "skipped"]) {
      expect(checkVisitStatus(status, "2026-06-15", today)).toEqual({ ok: true, value: status });
    }
  });

  it("a future visit can be skipped or planned, but not done", () => {
    expect(checkVisitStatus("skipped", "2026-06-16", today).ok).toBe(true);
    expect(checkVisitStatus("planned", "2026-06-16", today).ok).toBe(true);
    expect(checkVisitStatus("done", "2026-06-16", today)).toEqual({
      ok: false,
      error: "This visit is on Jun 16, 2026, which hasn't come yet. If it was done early, change its date first.",
    });
  });

  it("rejects unknown statuses", () => {
    expect(checkVisitStatus("cancelled", "2026-06-01", today)).toEqual({ ok: false, error: "Unknown visit status." });
  });
});

describe("parseExtraForm", () => {
  it("at a visit: description, price and notes; the date comes from the visit", () => {
    expect(parseExtraForm(form({ description: "Pet waste cleaning fee", price: "20", notes: "" }), null)).toEqual({
      ok: true,
      value: { description: "Pet waste cleaning fee", price: 20, notes: null, extra_date: null },
    });
  });

  it("straight to the agreement: its own date, within the term", () => {
    const fields = { description: "Hedge trimming", price: "85.50", extra_date: "2026-05-20", notes: "Front hedge" };
    expect(parseExtraForm(form(fields), TERM)).toEqual({
      ok: true,
      value: { description: "Hedge trimming", price: 85.5, notes: "Front hedge", extra_date: "2026-05-20" },
    });
    expect(parseExtraForm(form({ ...fields, extra_date: "2026-11-15" }), TERM)).toEqual({ ok: false, error: OUTSIDE });
    expect(parseExtraForm(form({ ...fields, extra_date: "" }), TERM)).toEqual({ ok: false, error: "Enter a date." });
  });

  it("a price of 0 is allowed (a free extra)", () => {
    expect(parseExtraForm(form({ description: "Hedge trimming", price: "0" }), null).ok).toBe(true);
  });

  it("rejects a missing description or price", () => {
    expect(parseExtraForm(form({ description: " ", price: "20" }), null)).toEqual({
      ok: false,
      error: "Choose an extra or type what it is.",
    });
    expect(parseExtraForm(form({ description: "x".repeat(101), price: "20" }), null).ok).toBe(false);
    for (const price of ["", "-20", "abc"]) {
      expect(parseExtraForm(form({ description: "Hedge trimming", price }), null)).toEqual({
        ok: false,
        error: "Enter the price, e.g. 20 or 20.50.",
      });
    }
  });
});

describe("removedAttachedVisits", () => {
  const attached = [
    { date: "2026-12-24", notes: "Gate code 1234", extras: 0 },
    { date: "2027-01-07", notes: null, extras: 2 },
  ];

  it("lists the planned visits with notes or extras that the new visit list drops", () => {
    expect(removedAttachedVisits(attached, [{ date: "2027-01-07" }, { date: "2026-12-23" }])).toEqual([attached[0]]);
  });

  it("nothing when every one is still in the list", () => {
    expect(removedAttachedVisits(attached, [{ date: "2026-12-24" }, { date: "2027-01-07" }])).toEqual([]);
  });
});

describe("groupVisitsAndExtras", () => {
  it("includes a billed month with nothing logged, in order", () => {
    const months = groupVisitsAndExtras([{ date: "2026-03-03", status: "done" }], [], ["2026-01", "2026-03"]);
    expect(months.map((m) => [m.month, m.visits.length])).toEqual([
      ["2026-01", 0],
      ["2026-03", 1],
    ]);
  });

  const visits = [
    { date: "2026-03-17", status: "skipped" },
    { date: "2026-03-03", status: "done" },
    { date: "2026-03-31", status: "planned" },
    { date: "2026-04-14", status: "done" },
  ];
  const extras = [
    { date: "2026-03-03", price: 20 },
    { date: "2026-03-20", price: 85.5 },
    { date: "2026-11-02", price: 20 },
  ];

  it("groups by month in date order, with done, skipped and the extras total", () => {
    const months = groupVisitsAndExtras(visits, extras);
    expect(months.map((m) => m.label)).toEqual(["March 2026", "April 2026", "November 2026"]);

    const [march, april, november] = months;
    expect(march.visits.map((v) => v.date)).toEqual(["2026-03-03", "2026-03-17", "2026-03-31"]);
    expect(march).toMatchObject({ done: 1, skipped: 1, extrasTotal: 105.5 });
    expect(april).toMatchObject({ done: 1, skipped: 0, extrasTotal: 0, extras: [] });
    // A month with only an extra still shows.
    expect(november).toMatchObject({ visits: [], done: 0, extrasTotal: 20 });
  });

  it("nothing gives no months", () => {
    expect(groupVisitsAndExtras([], [])).toEqual([]);
  });
});

describe("canDeleteAgreement", () => {
  it("allows deleting with only planned or skipped visits and no extras", () => {
    expect(canDeleteAgreement([], 0)).toBe(true);
    expect(canDeleteAgreement([{ status: "planned" }, { status: "skipped" }], 0)).toBe(true);
  });

  it("refuses once a visit is done or an extra is logged", () => {
    expect(canDeleteAgreement([{ status: "planned" }, { status: "done" }], 0)).toBe(false);
    expect(canDeleteAgreement([{ status: "planned" }], 1)).toBe(false);
  });
});
