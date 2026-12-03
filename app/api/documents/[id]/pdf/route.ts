import { NextResponse } from "next/server";
import { loadDocument } from "@/lib/documents/load";
import { htmlToPdf } from "@/lib/documents/pdf";
import { contentDisposition } from "@/lib/documents/http";

// An estimate or invoice as a PDF, as it is now. ?download=1 saves it under Robbie's file
// name; otherwise it opens in the browser.
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const doc = await loadDocument(id);
  if (!doc) return new NextResponse("Not found", { status: 404 });

  const pdf = await htmlToPdf(doc.html);
  const download = new URL(request.url).searchParams.get("download") === "1";

  return new NextResponse(new Uint8Array(pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": contentDisposition(doc.fileName, download),
      "Cache-Control": "no-store",
    },
  });
}
