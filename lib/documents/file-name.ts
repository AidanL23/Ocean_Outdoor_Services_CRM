// Downloaded and stored PDF file names, in Robbie's style:
// "P1061 Estimate - Fire Pit Area Installation 1 Cowrie Lane 9-15-2026.pdf".
// Pure, unit tested in file-name.test.ts.

import { splitAddress } from "@/lib/invoices/format";
import type { DocumentType } from "@/lib/invoices/status";

/** "2026-09-15" → "9-15-2026". */
export function fileNameDate(ymd: string): string {
  const [y, m, d] = ymd.split("-").map(Number);
  return `${m}-${d}-${y}`;
}

export function documentFileName({
  type,
  number,
  title,
  address,
  date,
}: {
  type: DocumentType;
  number: string;
  title: string | null;
  /** The property's address; only its first line (before the first comma) is used. */
  address: string | null;
  date: string;
}): string {
  const label = type === "estimate" ? "Estimate" : "Invoice";
  const rest = [title?.trim(), splitAddress(address).line1, fileNameDate(date)].filter(Boolean).join(" ");
  return safeFileName(`${number} ${label} - ${rest}`);
}

/** The name as a Windows-safe PDF file name. */
export function safeFileName(name: string): string {
  const safe = name
    // Characters Windows doesn't allow in file names, and control characters.
    .replace(/[\\/:*?"<>|\u0000-\u001f]/g, "-")
    .replace(/\s+/g, " ")
    .trim()
    // Windows drops trailing dots and spaces.
    .replace(/[. ]+$/, "");
  return `${safe}.pdf`;
}
