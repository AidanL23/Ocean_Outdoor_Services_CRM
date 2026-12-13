// An estimate or invoice as a self-contained HTML page, styled after Robbie's V4 documents
// (header band in the company colour, logo, company details from settings). The same HTML is shown as the
// preview and printed to PDF by headless Chromium (pdf.ts). Pure, unit tested in render.test.ts.

import type { DocumentModel, SummaryRow } from "./model";
import { paragraphs } from "./wording";

/** Escapes text for HTML content and attribute values. */
export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

const style = (accent: string) => `
@page { size: letter; margin: 0.5in 0 0.4in 0; }
@page :first { margin-top: 0; }
* { box-sizing: border-box; }
html, body { margin: 0; padding: 0; }
body { font-family: Arial, Helvetica, "Liberation Sans", sans-serif; font-size: 10.5pt; color: #000; line-height: 1.22;
  -webkit-print-color-adjust: exact; print-color-adjust: exact; }
.page { width: 8.5in; margin: 0 auto; background: #fff; }
.band { background: ${accent}; color: #fff; display: grid; grid-template-columns: 1fr auto 1fr; align-items: center;
  gap: 0.25in; padding: 0.15in 0.5in; min-height: 1.62in; }
.band .company { font-size: 12pt; line-height: 1.25; }
.band .company .name { font-size: 14pt; }
.band .company .gap { height: 0.8em; }
.band .logo { max-height: 1.45in; max-width: 2.2in; display: block; }
.band .heading { justify-self: end; font-family: Calibri, Carlito, Arial, sans-serif; font-size: 44pt; letter-spacing: 1px; }
.content { padding: 0.18in 0.5in 0; }
h1 { font-size: 16pt; margin: 0 0 0.12in; }
h2 { font-size: 12.5pt; margin: 0.14in 0 0.02in; page-break-after: avoid; }
.parties { display: flex; justify-content: space-between; margin: 0 0 0.1in 1.1in; }
.parties .label { font-weight: bold; }
.facts { display: grid; grid-template-columns: auto auto; column-gap: 0.15in; align-content: start; }
.facts .label { font-weight: bold; text-align: right; }
p { margin: 0 0 0.09in; white-space: pre-line; orphans: 2; widows: 2; }
table { width: 100%; border-collapse: collapse; margin: 0.05in 0 0.15in; page-break-inside: auto; }
tr { page-break-inside: avoid; }
th { background: ${accent}; color: #fff; font-size: 10pt; text-align: left; padding: 2px 8px; border: 1px solid #000; }
td { padding: 3px 8px; border: 1px solid #000; vertical-align: top; }
th.amount, td.amount { text-align: right; width: 1.6in; white-space: nowrap; }
th.date, td.date { width: 0.95in; }
tr.total td { background: #d9d9d9; font-weight: bold; }
tr.due td { background: #d9d9d9; font-weight: bold; }
tr.due td.amount, tr.due td.label { text-decoration: underline; }
.method { margin-top: 0.4in; font-weight: bold; }
.method .label { text-decoration: underline; margin-right: 1.5em; }
@media screen { body { background: #e5e7eb; padding: 16px 0; } .page { box-shadow: 0 1px 4px rgba(0,0,0,.2); min-height: 11in; } }
`;

function text(value: string): string {
  return escapeHtml(value);
}

function paragraphsHtml(value: string): string {
  return paragraphs(value)
    .map((p) => `<p>${text(p)}</p>`)
    .join("\n");
}

function summaryRowsHtml(rows: SummaryRow[], columns: number): string {
  return rows
    .map((row) => {
      const cls = row.emphasis ? ` class="${row.emphasis}"` : "";
      const lead = columns === 3 ? `<td class="date"></td>` : "";
      return `<tr${cls}>${lead}<td class="label">${text(row.label)}</td><td class="amount">${text(row.amount)}</td></tr>`;
    })
    .join("\n");
}

export function renderDocumentHtml(doc: DocumentModel): string {
  const company = doc.company;
  const addressLines = company.address.split(/\r?\n/).filter((l) => l.trim());
  const contact = [company.phone, company.email].filter(Boolean);
  const columns = doc.showLineDates ? 3 : 2;

  const lineRows = doc.lines
    .map(
      (line) =>
        `<tr>${doc.showLineDates ? `<td class="date">${text(line.date)}</td>` : ""}<td>${text(line.description)}</td><td class="amount">${text(line.amount)}</td></tr>`
    )
    .join("\n");

  const sections: string[] = [];
  if (doc.summary) sections.push(`<h2>Summary:</h2>\n${paragraphsHtml(doc.summary)}`);
  sections.push(`<h2>${doc.pricingHeading}</h2>
<table>
<thead><tr>${doc.showLineDates ? `<th class="date">Date</th>` : ""}<th>Description</th><th class="amount">Amount</th></tr></thead>
<tbody>
${lineRows}
${summaryRowsHtml(doc.pricingRows, columns)}
</tbody>
</table>`);
  if (doc.estimateSummary.length > 0) {
    sections.push(`<h2>Estimate Summary</h2>
<table>
<thead><tr><th>Description</th><th class="amount">Amount</th></tr></thead>
<tbody>
${summaryRowsHtml(doc.estimateSummary, 2)}
</tbody>
</table>`);
  }
  if (doc.allowanceText) sections.push(paragraphsHtml(doc.allowanceText));
  if (doc.paymentTerms) sections.push(`<h2>Payment Terms</h2>\n${paragraphsHtml(doc.paymentTerms)}`);
  if (doc.approval) sections.push(`<h2>Approval and Scheduling</h2>\n${paragraphsHtml(doc.approval)}`);
  if (doc.paymentMethod) {
    sections.push(
      `<div class="method"><span class="label">Preferred Payment Method:</span>${text(doc.paymentMethod)}</div>`
    );
  }
  if (doc.message) sections.push(`<div style="margin-top:0.25in">${paragraphsHtml(doc.message)}</div>`);

  const title = `${doc.heading === "ESTIMATE" ? "Estimate" : "Invoice"} ${doc.number}`;

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>${text(title)}</title>
<style>${style(company.accent)}</style>
</head>
<body>
<div class="page">
<header class="band">
<div class="company">
<div class="name">${text(company.name)}</div>
${addressLines.map((l) => `<div>${text(l)}</div>`).join("\n")}
${contact.length > 0 ? `<div class="gap"></div>\n${contact.map((c) => `<div>${text(c)}</div>`).join("\n")}` : ""}
</div>
<div>${company.logo ? `<img class="logo" src="${escapeHtml(company.logo)}" alt="">` : ""}</div>
<div class="heading">${doc.heading}</div>
</header>
<main class="content">
${doc.title ? `<h1>${text(doc.title)}</h1>` : ""}
<div class="parties">
<div>
<div class="label">${doc.heading} TO:</div>
<div>${text(doc.billTo.name)}</div>
${doc.billTo.lines.map((l) => `<div>${text(l)}</div>`).join("\n")}
</div>
<div class="facts">
${doc.facts.map((f) => `<div class="label">${text(f.label)}</div><div>${text(f.value)}</div>`).join("\n")}
</div>
</div>
${sections.join("\n")}
</main>
</div>
</body>
</html>
`;
}
