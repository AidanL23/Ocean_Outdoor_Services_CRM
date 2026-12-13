// A maintenance contract as a self-contained HTML page, styled after Robbie's 702 Orange St
// contract: the proposal and pricing, then additional services, policy and signature, then
// the schedule calendar, each on its own page, in the company colour from settings. The footer (page number and terms) is printed
// on every page by headless Chromium (renderContractFooter, pdf.ts); the preview shows it once
// at the end. Pure, unit tested in render.test.ts.

import { accentShades } from "@/lib/company/accent";
import { escapeHtml } from "@/lib/documents/render";
import type { CalendarYear } from "./calendar";
import type { ContractModel } from "./model";
import type { TextBlock } from "./wording";

/** Visit days on the calendar. */
const GREEN = "#3aa655";

const style = (accent: string) => `
@page { size: letter; margin: 0.6in 0.75in 1.05in 1in; }
* { box-sizing: border-box; }
html, body { margin: 0; padding: 0; }
body { font-family: Arial, Helvetica, "Liberation Sans", sans-serif; font-size: 10.5pt; color: #333; line-height: 1.3;
  -webkit-print-color-adjust: exact; print-color-adjust: exact; }
.sheet { page-break-after: always; position: relative; display: flow-root; }
.sheet:last-of-type { page-break-after: auto; }
.logo { position: absolute; top: 0; right: 0; width: 2.1in; height: 2.1in; object-fit: contain; }
.top { box-sizing: border-box; min-height: 2.1in; padding-right: 2.4in; }
/* Page 1: the title sits level with the middle of the logo. */
.top.title { padding-top: 0.8in; }
h1 { color: ${accent}; font-size: 20pt; text-transform: uppercase; line-height: 1.15; margin: 0;
  border-left: 7px double ${accent}; padding-left: 0.12in; }
h2 { color: ${accent}; font-size: 14pt; text-transform: uppercase; margin: 0.25in 0 0.12in; }
h3 { color: ${accent}; font-size: 13pt; margin: 0.22in 0 0.08in; }
h4 { color: #000; font-size: 11pt; margin: 0.3in 0 0.1in; }
p { margin: 0 0 0.08in; white-space: pre-line; }
ul { margin: 0 0 0.08in; padding-left: 0.3in; }
li { margin: 0 0 0.02in; }
.pricing { width: 100%; border-collapse: collapse; margin-top: 0.05in; page-break-inside: avoid; }
.pricing th { background: ${accentShades(accent).tint}; text-align: left; font-weight: bold; padding: 6px 10px; border: 1px solid ${accent}; }
.pricing td { padding: 6px 10px; border: 1px solid ${accent}; vertical-align: middle; }
.pricing td.cost div { margin: 3px 0; }
.pricing td.cost .sub { padding-left: 0.08in; }
.pricing td.price, .pricing th.price { width: 2.2in; text-align: center; }
.pricing tr.total td { background: ${accent}; color: #fff; font-weight: bold; border-color: ${accent}; vertical-align: top; }
.pricing tr.total td.price div { margin: 2px 0; }
.note { margin-top: 0.1in; color: #000; }
.plain { color: #000; }
.plain .policy { font-size: 9pt; }
.accept { text-align: center; color: #000; margin-top: 0.5in; }
.accept mark { background: #ffff00; }
.sign { margin: 0.55in auto 0.08in; width: 3.2in; border-top: 1px solid #000; }
.contact { text-align: center; color: #000; margin-top: 0.5in; }
.contact div { margin: 0 0 0.12in; }
.calendar-title { text-align: center; font-weight: bold; font-size: 9pt; color: #000; margin: 0.1in 0 0.12in; }
.months { display: grid; grid-template-columns: repeat(3, 1fr); column-gap: 0.25in; row-gap: 0.16in; }
.month { page-break-inside: avoid; }
.month .name { text-align: center; font-weight: bold; font-size: 8pt; color: #000; margin-bottom: 2px; }
.month table { width: 100%; border-collapse: collapse; font-size: 7.5pt; color: #000; }
.month th { font-weight: bold; border-bottom: 1px solid #000; padding: 1px 0; }
.month td { text-align: center; padding: 1px 0; height: 14px; }
.month td.visit { background: ${GREEN}; }
.calendar-note { margin-top: 0.12in; color: #555; }
.screen-footer { display: none; }
@media screen {
  body { background: #e5e7eb; padding: 16px 0; }
  .sheet { width: 8.5in; min-height: 11in; margin: 0 auto 16px; background: #fff; padding: 0.6in 0.75in 0.6in 1in;
    box-shadow: 0 1px 4px rgba(0,0,0,.2); }
  .logo { top: 0.6in; right: 0.75in; }
  .screen-footer { display: block; width: 8.5in; margin: 0 auto; background: #fff; padding: 0.2in 0.75in 0.3in 1in;
    text-align: right; font-size: 9pt; color: #000; box-shadow: 0 1px 4px rgba(0,0,0,.2); }
  .screen-footer .hint { text-align: left; color: #6b7280; font-size: 8pt; margin-bottom: 4px; }
}
`;

function blocksHtml(blocks: TextBlock[]): string {
  return blocks
    .map((b) =>
      b.kind === "paragraph"
        ? `<p>${escapeHtml(b.text)}</p>`
        : `<ul>${b.items.map((i) => `<li>${escapeHtml(i)}</li>`).join("")}</ul>`
    )
    .join("\n");
}

const div = (text: string, cls = "") => `<div${cls ? ` class="${cls}"` : ""}>${escapeHtml(text)}</div>`;

function calendarHtml(calendar: CalendarYear): string {
  const months = calendar.months
    .map(
      (m) => `<div class="month"><div class="name">${escapeHtml(m.name)}</div>
<table><thead><tr>${["S", "M", "T", "W", "T", "F", "S"].map((d) => `<th>${d}</th>`).join("")}</tr></thead>
<tbody>${m.weeks
        .map(
          (w) =>
            `<tr>${w.map((c) => (c ? `<td${c.visit ? ` class="visit"` : ""}>${c.day}</td>` : "<td></td>")).join("")}</tr>`
        )
        .join("")}</tbody></table></div>`
    )
    .join("\n");
  return `<div class="calendar-title">SERVICE SCHEDULE CALENDAR – ${calendar.year}</div>
<div class="months">${months}</div>`;
}

export function renderContractHtml(model: ContractModel): string {
  const logo = model.company.logo
    ? `<img class="logo" src="${escapeHtml(model.company.logo)}" alt="">`
    : "";
  const p = model.pricing;

  const page1 = `<section class="sheet">
${logo}
<div class="top title"><h1>${escapeHtml(model.title)}</h1></div>
${model.overview.length ? `<h2>Overview</h2>\n${blocksHtml(model.overview)}` : ""}
${model.objective.length ? `<h3>The Objective</h3>\n${blocksHtml(model.objective)}` : ""}
<h3>Pricing</h3>
<table class="pricing">
<thead><tr><th>Cost</th><th class="price">Price</th></tr></thead>
<tbody>
<tr><td class="cost">${div(p.serviceTitle)}${p.serviceLines.map((l) => div(l, "sub")).join("")}${div("Timeline")}${p.timelineLines.map((l) => div(l, "sub")).join("")}</td>
<td class="price">${p.priceLines.map((l) => div(l)).join("")}</td></tr>
<tr class="total"><td>Total:</td><td class="price">${p.totalLines.filter((l) => l !== "Total:").map((l) => div(l)).join("")}</td></tr>
</tbody>
</table>
${model.billing.length ? `<div class="note">${blocksHtml(model.billing)}</div>` : ""}
</section>`;

  const page2 = `<section class="sheet plain">
${logo}
<div class="top">
${model.additionalServices.length ? `<p style="margin-top:0.6in">Additional Services Available</p>\n${blocksHtml(model.additionalServices)}` : ""}
</div>
${model.petWaste.length ? `<h4>Pet Waste Fee Policy</h4>\n<div class="policy">${blocksHtml(model.petWaste)}</div>` : ""}
<div class="accept"><mark>Acceptance to Proceed with Work</mark> Date Starting: ${escapeHtml(model.term)}</div>
<div class="sign"></div>
<div class="accept" style="margin-top:0">${escapeHtml(model.signer)}</div>
<div class="contact">${model.contact.map((l) => div(l)).join("")}</div>
</section>`;

  const calendars = model.calendars
    .map(
      (c, i) => `<section class="sheet">
${calendarHtml(c)}
${i === model.calendars.length - 1 && model.calendarNote ? `<div class="calendar-note">${escapeHtml(model.calendarNote)}</div>` : ""}
</section>`
    )
    .join("\n");

  const screenFooter = model.footer.length
    ? `<div class="screen-footer"><div class="hint">Printed at the foot of every page, with the page number:</div>${model.footer.map((l) => div(l)).join("")}</div>`
    : "";

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>${escapeHtml(model.title)}</title>
<style>${style(model.company.accent)}</style>
</head>
<body>
${page1}
${page2}
${calendars}
${screenFooter}
</body>
</html>
`;
}

/**
 * The footer Chromium prints at the foot of every page: the page number (left) and the
 * footer terms (right). Chromium fills in the "pageNumber" span; it needs its own styles.
 */
export function renderContractFooter(model: ContractModel): string {
  return `<div style="width:100%; margin:0 0.75in 0 1in; display:flex; justify-content:space-between; align-items:flex-end; font-family:Arial, Helvetica, sans-serif; font-size:9pt; color:#000; -webkit-print-color-adjust:exact;">
<span class="pageNumber" style="color:${model.company.accent}; font-weight:bold; font-size:11pt;"></span>
<div style="text-align:right;">${model.footer.map((l) => `<div>${escapeHtml(l)}</div>`).join("")}</div>
</div>`;
}
