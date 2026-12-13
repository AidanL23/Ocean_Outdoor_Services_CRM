import { describe, expect, it } from "vitest";
import { buildContractModel } from "./model";
import { renderContractFooter, renderContractHtml } from "./render";
import { AGREEMENT_702, COMPANY, PARTS_702, TASKS_702, VISITS_702, WORDING_702 } from "./test-fixtures";

const model = (overrides = {}) =>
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

describe("renderContractHtml", () => {
  it("renders the proposal, pricing, acceptance and a calendar page", () => {
    const html = renderContractHtml(model());
    expect(html).toMatch(/^<!DOCTYPE html>/);
    expect(html).toContain("<h1>Proposal for 702 Orange St</h1>");
    expect(html).toContain("<div>$65 Per Visit</div><div>For 18 Visits</div>");
    expect(html).toContain("<div>Divided by 8 months:</div><div>$146 per month</div>");
    expect(html).toContain("<mark>Acceptance to Proceed with Work</mark> Date Starting: March 1, 2026 – October 31, 2026");
    expect(html).toContain("SERVICE SCHEDULE CALENDAR – 2026");
    expect(html.match(/class="visit"/g)).toHaveLength(18);
    expect(html.match(/<section class="sheet/g)).toHaveLength(3);
  });

  it("escapes everything typed", () => {
    const html = renderContractHtml(
      model({ clientName: "<b>Amy</b>", wording: { ...WORDING_702, overview_text: "<script>x</script>" } })
    );
    expect(html).not.toContain("<script>x");
    expect(html).not.toContain("<b>Amy");
    expect(html).toContain("&lt;b&gt;Amy");
  });

  it("uses the company colour for headings, the pricing table and the page number", () => {
    const green = model({ company: { ...COMPANY, accent: "#047857" } });
    expect(renderContractHtml(green)).toContain("h1 { color: #047857;");
    expect(renderContractHtml(green)).toContain(".pricing tr.total td { background: #047857;");
    expect(renderContractFooter(green)).toContain("color:#047857");
  });

  it("leaves out the pet waste policy when blank, and the calendar when there are no visits", () => {
    const html = renderContractHtml(model({ visits: [], wording: { ...WORDING_702, pet_waste_text: "" } }));
    expect(html).not.toContain("Pet Waste Fee Policy");
    expect(html).not.toContain("SERVICE SCHEDULE CALENDAR");
  });
});

describe("renderContractFooter", () => {
  it("has the page number and each footer line, escaped", () => {
    const footer = renderContractFooter(model({ wording: { ...WORDING_702, footer_text: "Good for 7 days & more" } }));
    expect(footer).toContain(`class="pageNumber"`);
    expect(footer).toContain("<div>Good for 7 days &amp; more</div>");
  });
});
