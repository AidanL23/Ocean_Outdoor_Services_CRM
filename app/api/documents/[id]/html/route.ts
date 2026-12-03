import { NextResponse } from "next/server";
import { loadDocument } from "@/lib/documents/load";
import { DOCUMENT_CSP } from "@/lib/documents/http";

// An estimate or invoice as HTML: the preview on its page, exactly what the PDF prints.
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const doc = await loadDocument(id);
  if (!doc) return new NextResponse("Not found", { status: 404 });

  return new NextResponse(doc.html, {
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Content-Security-Policy": DOCUMENT_CSP,
      "Cache-Control": "no-store",
    },
  });
}
