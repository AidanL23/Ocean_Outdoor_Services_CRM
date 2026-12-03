import { NextResponse } from "next/server";
import { supabase } from "@/lib/supabase/server";
import { contentDisposition } from "@/lib/documents/http";
import { DOCUMENTS_BUCKET } from "@/lib/documents/storage";

// A PDF saved as sent, from the private "documents" bucket. ?download=1 saves it;
// otherwise it opens in the browser. It never changes, so it can be cached.
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { data: file, error } = await supabase
    .from("document_pdfs")
    .select("file_name, storage_path")
    .eq("id", id)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!file) return new NextResponse("Not found", { status: 404 });

  const { data, error: downloadError } = await supabase.storage.from(DOCUMENTS_BUCKET).download(file.storage_path);
  if (downloadError) return new NextResponse("Not found", { status: 404 });

  const download = new URL(request.url).searchParams.get("download") === "1";
  return new NextResponse(data, {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": contentDisposition(file.file_name, download),
      "Cache-Control": "private, max-age=31536000, immutable",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
