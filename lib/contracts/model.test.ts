import { describe, expect, it } from "vitest";
import { buildContractModel, contractFileName, priceLines, timelineLines, totalLines } from "./model";
import { AGREEMENT_702, COMPANY, PARTS_702, TASKS_702, VISITS_702, WORDING_702 } from "./test-fixtures";

const build = (overrides: Partial<Parameters<typeof buildContractModel>[0]> = {}) =>
  buildContractModel({
    agreement: AGREEMENT_702,
    serviceType: "Lawn Maintenance",
    clientName: "Amy Brown",
    address: "702 Orange St, Wilmington, NC 28401",
    tasks: TASKS_702,
    parts: PARTS_702,
    visits: VISITS_702,
    wording: WORDING_702,
    company: COMPANY,
    ...overrides,
  });

describe("buildContractModel: the 702 Orange St contract", () => {
  it("is a proposal for the property, signed by the client, over the agreement's term", () => {
    const m = build();
    expect(m.title).toBe("Proposal for 702 Orange St");
    expect(m.signer).toBe("Amy Brown - Home Owner");
    expect(m.term).toBe("March 1, 2026 – October 31, 2026");
  });

  it("prices 18 visits at $65: $1,170 over 8 months is $146 a month", () => {
    const { pricing } = build();
    expect(pricing.serviceTitle).toBe("Recurring Lawn Maintenance");
    expect(pricing.serviceLines[0]).toBe("-Mowing of lawn in front and side of the property");
    expect(pricing.priceLines).toEqual(["$65 Per Visit", "For 18 Visits"]);
    expect(pricing.totalLines).toEqual(["Total:", "$1,170", "Divided by 8 months:", "$146 per month"]);
  });

  it("describes the timeline as on the 702 contract", () => {
    expect(build().pricing.timelineLines).toEqual([
      "-Every other week until the end of October",
      "-Starting on Tuesday March 3rd: 3 in March, 2 in April, 2 in May, 2 in June, 2 in July, 2 in August, 3 in September, 2 in October.",
      "-Total of 18 services. See the schedule calendar on the last page.",
    ]);
  });

  it("fills the wording's placeholders and splits bullets from paragraphs", () => {
    const m = build();
    expect(m.overview).toEqual([
      {
        kind: "paragraph",
        text: "Ocean Outdoor Services LLC is pleased to submit this proposal for lawn maintenance services. Our goal is to keep your property healthy, well-manicured, and visually appealing throughout the year. We will provide service visits in alignment with the season in Eastern North Carolina. Each visit will include mowing, edging, trimming, and blowing to ensure your lawn and surrounding areas are neat and well-maintained.",
      },
    ]);
    expect(m.objective).toEqual([{ kind: "bullets", items: ["To maintain a natural, healthy, and clean property"] }]);
    expect(m.additionalServices).toEqual([
      { kind: "paragraph", text: "10% discount rate of normal service cost:" },
      {
        kind: "bullets",
        items: [
          "Planting",
          "Sod Installation",
          "Tree Work",
          "Mulch",
          "Shrub Removal/Installation",
          "Interior or Outside Structure Demolition",
          "Junk Removal",
          "General Service Work",
          "Storm Damage",
        ],
      },
    ]);
    expect(m.contact).toEqual([
      "(Contact with any questions or recommended changes with proposal)",
      "Robert Van Pelt – Owner/Manager",
      "910-442-8514",
      "Oceanoutdoorservices@gmail.com",
    ]);
    expect(m.footer).toHaveLength(3);
  });

  it("has a 2026 calendar with the 18 visit days marked", () => {
    const [calendar, ...more] = build().calendars;
    expect(more).toEqual([]);
    expect(calendar.year).toBe(2026);
    const marked = calendar.months.flatMap((mo) => mo.weeks.flat()).filter((c) => c?.visit).map((c) => c!.date);
    expect(marked).toEqual(VISITS_702.map((v) => v.visit_date));
  });

  it("leaves skipped visits out of the counts, totals and calendar", () => {
    const visits = VISITS_702.map((v, i) => (i === 0 ? { ...v, status: "skipped" } : v));
    const m = build({ visits });
    expect(m.pricing.priceLines).toEqual(["$65 Per Visit", "For 17 Visits"]);
    expect(m.pricing.totalLines[1]).toBe("$1,105");
    expect(m.calendars[0].months[2].weeks.flat().find((c) => c?.date === "2026-03-03")?.visit).toBe(false);
  });

  it("names the contract like Robbie's file, falling back to the client without an address", () => {
    expect(contractFileName({ address: "702 Orange St, Wilmington", clientName: "Amy Brown", startDate: "2026-03-01", version: 1 })).toBe(
      "Maintenance Contract for 702 Orange St 2026 V1.pdf"
    );
    expect(build({ address: null }).title).toBe("Proposal for Amy Brown");
  });
});

describe("timelineLines", () => {
  it("lists each schedule part, and says when visits are booked as needed", () => {
    const parts = [
      { start_date: "2026-03-03", end_date: "2026-05-31", interval_weeks: 1 },
      { start_date: "2026-06-02", end_date: "2026-10-31", interval_weeks: 3 },
    ];
    const lines = timelineLines(parts, [{ date: "2026-03-03" }, { date: "2026-06-02" }]);
    expect(lines.slice(0, 2)).toEqual(["-Every week from March 3 to May 31", "-Every 3 weeks from June 2 to October 31"]);
    expect(lines[2]).toBe("-Starting on Tuesday March 3rd: 1 in March, 1 in June.");
    expect(timelineLines([], [])).toEqual(["-Visits are booked as needed."]);
  });
});

describe("priceLines and totalLines", () => {
  it("lists each price with its visit count", () => {
    expect(priceLines([{ price: 65 }, { price: 65 }, { price: 80 }], null)).toEqual([
      "$65 Per Visit",
      "For 2 Visits",
      "$80 Per Visit",
      "For 1 Visit",
    ]);
  });

  it("bills a per-visit agreement per visit, with no monthly price", () => {
    const perVisit = { ...AGREEMENT_702, billing_type: "per_visit", billing_months: null, monthly_price: null, price_per_visit: 40 };
    expect(totalLines(perVisit, [{ price: 40 }, { price: 40 }])).toEqual(["Total:", "$80", "For 2 visits, billed per visit"]);
    expect(totalLines(perVisit, [])).toEqual(["Billed per visit"]);
    expect(priceLines([], 40)).toEqual(["$40 Per Visit"]);
  });
});
