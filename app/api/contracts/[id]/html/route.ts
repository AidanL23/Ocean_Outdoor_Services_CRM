import { NextResponse } from "next/server";
import { loadContract } from "@/lib/contracts/load";
import { DOCUMENT_CSP } from "@/lib/documents/http";

// A contract as HTML: the preview on its page (the PDF also prints the footer on every page).
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const contract = await loadContract(id);
  if (!contract) return new NextResponse("Not found", { status: 404 });

  return new NextResponse(contract.html, {
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Content-Security-Policy": DOCUMENT_CSP,
      "Cache-Control": "no-store",
    },
  });
}
