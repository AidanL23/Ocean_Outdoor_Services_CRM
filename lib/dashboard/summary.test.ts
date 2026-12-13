import { describe, expect, it } from "vitest";
import { dueForContact, lastVisitDay, unpaidSummary, visitSummary } from "./summary";

const TZ = "America/New_York";
const TODAY = "2026-12-10";
const NOW = new Date("2026-12-10T17:00:00Z");

describe("dueForContact", () => {
  const client = (name: string, status: string, lastContactAt: string | null) => ({ name, status, lastContactAt });
  const names = (clients: ReturnType<typeof client>[]) =>
    dueForContact(clients, { greenDays: 14, yellowDays: 30 }, NOW, TZ).map((c) => c.name);

  it("lists yellow and red leads and active clients, longest ago first", () => {
    expect(
      names([
        client("yellow", "active", "2026-11-16T17:00:00Z"),
        client("green", "active", "2026-12-08T17:00:00Z"),
        client("red", "lead", "2026-10-31T17:00:00Z"),
        client("reddest", "active", "2026-09-26T17:00:00Z"),
      ])
    ).toEqual(["reddest", "red", "yellow"]);
  });

  it("starts the day after the green limit", () => {
    expect(names([client("14 days", "lead", "2026-11-26T17:00:00Z"), client("15 days", "lead", "2026-11-25T17:00:00Z")])).toEqual([
      "15 days",
    ]);
  });

  it("leaves out declined and past clients, and those never contacted", () => {
    expect(
      names([
        client("declined", "declined", "2026-01-01T17:00:00Z"),
        client("past", "past", "2026-01-01T17:00:00Z"),
        client("never", "lead", null),
      ])
    ).toEqual([]);
  });
});

describe("unpaidSummary", () => {
  const invoice = (number: string, due_date: string | null, price: number, paid: number[] = [], tax_rate = 0) => ({
    number,
    due_date,
    tax_rate,
    lines: [{ qty: 1, unit_price: price, discount_pct: 0 }],
    payments: paid.map((amount) => ({ amount })),
  });

  it("counts what is still owed, tax and payments included", () => {
    const { list, due, overdue } = unpaidSummary(
      [invoice("M11005", "2026-12-20", 640), invoice("P2089", "2026-12-08", 1850, [500]), invoice("P2090", "2026-12-21", 100, [], 0.07)],
      TODAY
    );
    expect(list.map((i) => [i.number, i.amountDue, i.overdue])).toEqual([
      ["P2089", 1350, true],
      ["M11005", 640, false],
      ["P2090", 107, false],
    ]);
    expect(due).toBe(2097);
    expect(overdue).toBe(1350);
  });

  it("isn't overdue on its due date, or without one, which goes last", () => {
    const { list } = unpaidSummary([invoice("none", null, 10), invoice("today", TODAY, 10), invoice("yesterday", "2026-12-09", 10)], TODAY);
    expect(list.map((i) => [i.number, i.overdue])).toEqual([
      ["yesterday", true],
      ["today", false],
      ["none", false],
    ]);
  });

  it("keeps one paid in full at the end, never overdue and out of the totals", () => {
    const { list, due, overdue } = unpaidSummary(
      [invoice("paid", "2026-12-01", 500, [500]), invoice("overpaid", "2026-12-02", 100, [150]), invoice("owed", "2026-12-20", 200)],
      TODAY
    );
    expect(list.map((i) => [i.number, i.paidInFull, i.overdue])).toEqual([
      ["owed", false, false],
      ["paid", true, false],
      ["overpaid", true, false],
    ]);
    expect(due).toBe(200);
    expect(overdue).toBe(0);
  });

  it("doesn't call an invoice with nothing on it paid", () => {
    expect(unpaidSummary([invoice("empty", null, 0)], TODAY).list[0].paidInFull).toBe(false);
  });

  it("is zero with no invoices", () => {
    expect(unpaidSummary([], TODAY)).toEqual({ list: [], due: 0, overdue: 0 });
  });
});

describe("visitSummary", () => {
  it("covers seven days from today", () => {
    expect(lastVisitDay(TODAY)).toBe("2026-12-16");
  });

  it("groups the coming days' visits by day and keeps past ones apart", () => {
    const visit = (id: string, date: string) => ({ id, date });
    const result = visitSummary(
      [
        visit("d", "2026-12-15"),
        visit("too far", "2026-12-17"),
        visit("last day", "2026-12-16"),
        visit("today", TODAY),
        visit("late", "2026-12-09"),
        visit("later", "2026-11-30"),
        visit("e", "2026-12-15"),
      ],
      TODAY
    );
    expect(result.notMarked.map((v) => v.id)).toEqual(["later", "late"]);
    expect(result.days.map((d) => [d.date, d.visits.map((v) => v.id)])).toEqual([
      [TODAY, ["today"]],
      ["2026-12-15", ["d", "e"]],
      ["2026-12-16", ["last day"]],
    ]);
  });
});
