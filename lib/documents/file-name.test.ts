import { describe, expect, it } from "vitest";
import { documentFileName, fileNameDate } from "./file-name";

describe("documentFileName", () => {
  it("follows Robbie's naming: number, type, title, street address, date", () => {
    expect(
      documentFileName({
        type: "estimate",
        number: "P1061",
        title: "Fire Pit Area Installation",
        address: "1 Cowrie Ln, Wrightsville Beach, NC 28480",
        date: "2026-09-15",
      })
    ).toBe("P1061 Estimate - Fire Pit Area Installation 1 Cowrie Ln 9-15-2026.pdf");
  });

  it("names invoices, and leaves out a missing title or address", () => {
    expect(documentFileName({ type: "invoice", number: "M11001", title: null, address: null, date: "2026-10-31" })).toBe(
      "M11001 Invoice - 10-31-2026.pdf"
    );
  });

  it("replaces characters Windows doesn't allow, and squeezes spaces", () => {
    expect(
      documentFileName({
        type: "invoice",
        number: "P1061-2",
        title: 'Patio / Walk: "phase 2"?',
        address: "1  Cowrie Ln",
        date: "2026-10-26",
      })
    ).toBe("P1061-2 Invoice - Patio - Walk- -phase 2-- 1 Cowrie Ln 10-26-2026.pdf");
  });

  it("keeps an & in the title", () => {
    expect(
      documentFileName({ type: "invoice", number: "P1061", title: "Fire Pit & Clean Up", address: null, date: "2026-10-26" })
    ).toBe("P1061 Invoice - Fire Pit & Clean Up 10-26-2026.pdf");
  });
});

describe("fileNameDate", () => {
  it("writes month-day-year without leading zeros", () => {
    expect(fileNameDate("2026-09-05")).toBe("9-5-2026");
  });
});
