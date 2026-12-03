// Response headers for documents. Pure, unit tested in http.test.ts.

/**
 * Content-Disposition for a PDF: shown in the browser ("inline") or saved ("attachment")
 * under its file name. The plain filename is an ASCII fallback; filename* carries the
 * real name (RFC 6266), so "&" and accented letters survive.
 */
export function contentDisposition(fileName: string, download: boolean): string {
  const ascii = fileName.replace(/[^\x20-\x7e]/g, "_").replace(/["\\]/g, "_");
  const encoded = encodeURIComponent(fileName).replace(/['()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);
  return `${download ? "attachment" : "inline"}; filename="${ascii}"; filename*=UTF-8''${encoded}`;
}

/**
 * The preview page may only use its own inline styles and data: images (the logo), and
 * runs no scripts.
 */
export const DOCUMENT_CSP = "default-src 'none'; style-src 'unsafe-inline'; img-src data:; frame-ancestors 'self'";
