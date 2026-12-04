import "server-only";
import { existsSync } from "fs";
import puppeteer from "puppeteer-core";

// Where to look for a Chromium-based browser when CHROME_PATH isn't set. On Windows,
// Microsoft Edge is always installed. A server (e.g. a cloud container later) installs Chromium and sets
// CHROME_PATH (or uses one of the Linux paths below).
const CANDIDATES: Record<string, string[]> = {
  win32: [
    "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
    "C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe",
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
  ],
  darwin: [
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    "/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge",
  ],
  linux: ["/usr/bin/chromium", "/usr/bin/chromium-browser", "/usr/bin/google-chrome", "/usr/bin/google-chrome-stable"],
};

function browserPath(): string {
  const configured = process.env.CHROME_PATH?.trim();
  if (configured) return configured;
  const found = (CANDIDATES[process.platform] ?? []).find((p) => existsSync(p));
  if (!found) {
    throw new Error("No Chrome, Chromium or Edge browser found to make the PDF. Set CHROME_PATH to one.");
  }
  return found;
}

/**
 * Prints a self-contained HTML document (render.ts) to a Letter-size PDF. Scripts are off
 * and the page may not load anything over the network: everything it needs, the logo
 * included, is in the HTML. `footer` is HTML printed at the foot of every page (contracts:
 * the page number and terms); the page's bottom margin must leave room for it.
 */
export async function htmlToPdf(html: string, { footer }: { footer?: string } = {}): Promise<Buffer> {
  const browser = await puppeteer.launch({ executablePath: browserPath(), headless: true });
  try {
    const page = await browser.newPage();
    await page.setJavaScriptEnabled(false);
    await page.setRequestInterception(true);
    page.on("request", (request) => {
      if (request.url().startsWith("data:")) void request.continue();
      else void request.abort();
    });
    await page.setContent(html, { waitUntil: "load" });
    const pdf = await page.pdf({
      format: "letter",
      printBackground: true,
      preferCSSPageSize: true,
      ...(footer ? { displayHeaderFooter: true, headerTemplate: "<span></span>", footerTemplate: footer } : {}),
    });
    return Buffer.from(pdf);
  } finally {
    await browser.close();
  }
}
