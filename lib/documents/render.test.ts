import { describe, expect, it } from "vitest";
import { buildDocumentModel } from "./model";
import { escapeHtml, renderDocumentHtml } from "./render";
import { ADDRESS, CLIENT, COMPANY, DEPOSIT_1061, INVOICE_1061, INVOICE_1061_LINES } from "./test-fixtures";

const render = (overrides = {}, company = COMPANY) =>
  renderDocumentHtml(
    buildDocumentModel({
      doc: { ...INVOICE_1061, ...overrides },
      lines: INVOICE_1061_LINES,
      payments: [DEPOSIT_1061],
      clientName: CLIENT,
      address: ADDRESS,
      company,
    })
  );

describe("escapeHtml", () => {
  it("escapes the characters that matter in HTML", () => {
    expect(escapeHtml(`<b class="x">Tom & Jerry's</b>`)).toBe("&lt;b class=&quot;x&quot;&gt;Tom &amp; Jerry&#39;s&lt;/b&gt;");
  });
});

describe("renderDocumentHtml", () => {
  it("renders the invoice's company, title, lines and amount due", () => {
    const html = render();
    expect(html).toMatch(/^<!DOCTYPE html>/);
    expect(html).toContain("Ocean Outdoor Services");
    expect(html).toContain("(910) 442-8514");
    expect(html).toContain("<h1>Fire Pit Area Installation &amp; Clean Up</h1>");
    expect(html).toContain("Mr. &amp; Mrs. Van Dessel");
    expect(html).toContain("Deposit Paid on 9/24/2026");
    expect(html).toContain("Minus $3,305");
    expect(html).toContain("$4,160");
    expect(html).toContain("Preferred Payment Method:");
  });

  it("escapes everything typed, so it can't add markup", () => {
    const html = render({ title: "<script>alert(1)</script>", summary: "<img src=x onerror=alert(1)>" });
    expect(html).not.toContain("<script>");
    expect(html).not.toContain("<img src=x");
    expect(html).toContain("&lt;script&gt;");
  });

  it("shows the logo only when there is one", () => {
    expect(render()).not.toContain("<img");
    expect(render({}, { ...COMPANY, logo: "data:image/png;base64,AAAA" })).toContain(
      `<img class="logo" src="data:image/png;base64,AAAA" alt="">`
    );
  });

  it("uses the company colour for the band and table headings", () => {
    const html = render({}, { ...COMPANY, accent: "#047857" });
    expect(html).toContain(".band { background: #047857;");
    expect(html).toContain("th { background: #047857;");
  });

  it("splits the summary into paragraphs", () => {
    expect(render()).toContain("final site restoration.</p>\n<p>Additional clean-up");
  });
});
