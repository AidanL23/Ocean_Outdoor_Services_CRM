import { describe, expect, it } from "vitest";
import { followDueDate, isTypedDate } from "./due-date";

describe("followDueDate", () => {
  it("moves a due date that is still the settings' number of days out", () => {
    expect(followDueDate("2026-12-03", "2026-11-20", "2026-12-13", 10)).toBe("2026-11-30");
  });

  it("keeps a due date set by hand", () => {
    expect(followDueDate("2026-12-03", "2026-11-20", "2026-12-31", 10)).toBe("2026-12-31");
  });

  it("keeps a blank due date blank", () => {
    expect(followDueDate("2026-12-03", "2026-11-20", "", 10)).toBe("");
  });

  it("waits while the year is still being typed", () => {
    expect(followDueDate("2026-12-03", "0002-12-03", "2026-12-13", 10)).toBe("2026-12-13");
    expect(followDueDate("2026-12-03", "", "2026-12-13", 10)).toBe("2026-12-13");
  });

  it("works across a month and year end", () => {
    expect(followDueDate("2026-12-03", "2026-12-28", "2026-12-13", 10)).toBe("2027-01-07");
  });
});

describe("isTypedDate", () => {
  it("accepts a finished date and refuses one mid-typing", () => {
    expect(isTypedDate("2026-12-03")).toBe(true);
    expect(isTypedDate("0020-12-03")).toBe(false);
    expect(isTypedDate("")).toBe(false);
  });
});
