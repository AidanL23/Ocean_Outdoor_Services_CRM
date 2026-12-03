import { describe, expect, it } from "vitest";
import { fillWording, paragraphs, unknownPlaceholders, withoutDeposit, type WordingValues } from "./wording";

const values: WordingValues = {
  company_name: "Ocean Outdoor Services",
  expected_price: "$6,865",
  allowance: "$1,030",
  max_price: "$7,895",
  deposit: "$3,305",
  deposit_description: "Materials and Equipment Rental",
  balance: "$3,560",
  payment_method: "Zelle to OceanOutdoorServices@gmail.com",
  good_until: "Sep 30, 2026",
};

describe("fillWording", () => {
  it("fills in the document's numbers", () => {
    expect(fillWording("A {deposit} deposit; the remaining balance of {balance}.", values)).toBe(
      "A $3,305 deposit; the remaining balance of $3,560."
    );
    expect(fillWording("send the {deposit} deposit by {payment_method}.", values)).toBe(
      "send the $3,305 deposit by Zelle to OceanOutdoorServices@gmail.com."
    );
  });

  it("fills the same placeholder more than once", () => {
    expect(fillWording("{allowance} / {allowance}", values)).toBe("$1,030 / $1,030");
  });

  it("leaves unknown placeholders and other braces as typed", () => {
    expect(fillWording("{deposti} {Deposit} {} { deposit }", values)).toBe("{deposti} {Deposit} {} { deposit }");
  });

  it("doesn't treat a filled-in value as a placeholder", () => {
    expect(fillWording("{company_name}", { ...values, company_name: "{deposit}" })).toBe("{deposit}");
  });
});

describe("unknownPlaceholders", () => {
  it("lists each unknown placeholder once", () => {
    expect(unknownPlaceholders("{deposti} {deposit} {deposti} {total}")).toEqual(["deposti", "total"]);
  });

  it("is empty when every placeholder is known", () => {
    expect(unknownPlaceholders("{max_price} and {good_until}")).toEqual([]);
  });
});

describe("withoutDeposit", () => {
  it("leaves out a paragraph that starts with the deposit, and a deposit sentence elsewhere", () => {
    const terms =
      "A {deposit} scheduling deposit is due upon acceptance. This allows {company_name} to reserve the schedule.\n\nThe remaining base balance of {balance} is due upon project completion.";
    expect(withoutDeposit(terms)).toBe("The remaining base balance of {balance} is due upon project completion.");

    const approval =
      "To approve this estimate, reply by email or text. Once approved, please send the {deposit} deposit by {payment_method}. We will then confirm the schedule.";
    expect(withoutDeposit(approval)).toBe("To approve this estimate, reply by email or text. We will then confirm the schedule.");
  });

  it("also drops sentences with {deposit_description}, and keeps other paragraphs as typed", () => {
    expect(withoutDeposit("One\nline.\n\nIt covers {deposit_description}.")).toBe("One\nline.");
    expect(withoutDeposit("No deposit here.")).toBe("No deposit here.");
  });
});

describe("paragraphs", () => {
  it("splits at blank lines and keeps single line breaks", () => {
    expect(paragraphs("One\nstill one\n\n  Two  \r\n\r\nThree")).toEqual(["One\nstill one", "Two", "Three"]);
  });

  it("is empty for blank text", () => {
    expect(paragraphs("  \n\n ")).toEqual([]);
    expect(paragraphs(null)).toEqual([]);
  });
});
