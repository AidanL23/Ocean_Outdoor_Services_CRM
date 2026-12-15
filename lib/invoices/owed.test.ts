import { describe, expect, it } from "vitest";
import { isOverdue, isPaidInFull, listedDocument, type ListedDocumentRow } from "./owed";

const TODAY = "2026-12-14";

/** One line of $4,350, no tax, no payments: change what a test needs. */
function row(overrides: Partial<ListedDocumentRow> = {}): ListedDocumentRow {
  return {
    document_type: "invoice",
    status: "unpaid",
    invoice_date: "2026-11-28",
    due_date: "2026-12-08",
    tax_rate: "0",
    invoice_line_items: [{ qty: "1", unit_price: "4350", discount_pct: "0" }],
    payments: [],
    ...overrides,
  };
}

describe("isPaidInFull", () => {
  it("needs a payment: nothing due with no payments is an empty invoice", () => {
    expect(isPaidInFull(0, 1)).toBe(true);
    expect(isPaidInFull(-5, 2)).toBe(true);
    expect(isPaidInFull(0, 0)).toBe(false);
    expect(isPaidInFull(10, 1)).toBe(false);
  });
});

describe("isOverdue", () => {
  const unpaid = { status: "unpaid", due_date: "2026-12-08", amountDue: 100, paymentCount: 0 };

  it("is an unpaid invoice past its due date", () => {
    expect(isOverdue(unpaid, TODAY)).toBe(true);
  });

  it("isn't yet on the due date itself", () => {
    expect(isOverdue({ ...unpaid, due_date: TODAY }, TODAY)).toBe(false);
  });

  it("isn't with no due date, or once payments cover it", () => {
    expect(isOverdue({ ...unpaid, due_date: null }, TODAY)).toBe(false);
    expect(isOverdue({ ...unpaid, amountDue: 0, paymentCount: 1 }, TODAY)).toBe(false);
  });

  it.each(["draft", "paid", "void", "uncollectible"])("isn't when the invoice is %s", (status) => {
    expect(isOverdue({ ...unpaid, status }, TODAY)).toBe(false);
  });
});

describe("listedDocument", () => {
  it("shows an overdue invoice as overdue, with its due date", () => {
    expect(listedDocument(row(), TODAY)).toEqual({
      total: 4350,
      amountDue: 4350,
      overdue: true,
      shownStatus: "overdue",
      when: "Due Dec 8, 2026",
      detail: "Due Dec 8, 2026",
    });
  });

  it("adds what is still due after a part payment to the detail, not to `when`", () => {
    const listed = listedDocument(row({ payments: [{ amount: "2500" }] }), TODAY);
    expect(listed.amountDue).toBe(1850);
    expect(listed.detail).toBe("Due Dec 8, 2026 · $1,850 still due");
    expect(listed.when).toBe("Due Dec 8, 2026");
  });

  it("keeps an unpaid invoice not yet due as unpaid", () => {
    const listed = listedDocument(row({ due_date: "2026-12-20" }), TODAY);
    expect(listed.shownStatus).toBe("unpaid");
    expect(listed.overdue).toBe(false);
    expect(listed.detail).toBe("Due Dec 20, 2026");
  });

  it("shows the invoice date when there is no due date", () => {
    expect(listedDocument(row({ due_date: null }), TODAY).detail).toBe("Nov 28, 2026");
  });

  it("shows a paid, void or draft invoice's date, not its due date", () => {
    for (const status of ["paid", "void", "draft"]) {
      const listed = listedDocument(row({ status }), TODAY);
      expect(listed.detail).toBe("Nov 28, 2026");
      expect(listed.shownStatus).toBe(status);
    }
  });

  it("treats an unpaid invoice its payments cover as owing nothing", () => {
    const listed = listedDocument(row({ payments: [{ amount: "4350" }] }), TODAY);
    expect(listed).toMatchObject({ amountDue: 0, overdue: false, shownStatus: "unpaid", detail: "Nov 28, 2026" });
  });

  it("adds tax and line discounts to the total", () => {
    const listed = listedDocument(
      row({ tax_rate: "0.07", invoice_line_items: [{ qty: "2", unit_price: "100", discount_pct: "10" }] }),
      TODAY
    );
    expect(listed.total).toBe(192.6);
  });

  it("shows an open estimate's good-until date, and a decided one's date", () => {
    const estimate = { document_type: "estimate", due_date: "2026-12-24", payments: [] };
    expect(listedDocument(row({ ...estimate, status: "sent" }), TODAY).detail).toBe("Good until Dec 24, 2026");
    expect(listedDocument(row({ ...estimate, status: "draft" }), TODAY).detail).toBe("Good until Dec 24, 2026");
    expect(listedDocument(row({ ...estimate, status: "accepted" }), TODAY).detail).toBe("Nov 28, 2026");
  });

  it("never calls an estimate overdue, even past its good-until date", () => {
    const listed = listedDocument(row({ document_type: "estimate", status: "sent", due_date: "2026-12-01" }), TODAY);
    expect(listed.overdue).toBe(false);
    expect(listed.shownStatus).toBe("sent");
  });
});
