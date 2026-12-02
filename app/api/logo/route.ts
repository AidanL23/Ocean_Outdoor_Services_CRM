import { NextResponse } from "next/server";
import { supabase } from "@/lib/supabase/server";
import { getBranding } from "@/lib/settings";

// The company logo, from the private "branding" Storage bucket. Pages link to
// /api/logo?v=<file name>; a new upload gets a new file name, so it can be cached for good.
export async function GET() {
  const { logoPath } = await getBranding();
  if (!logoPath) return new NextResponse(null, { status: 404 });

  const { data, error } = await supabase.storage.from("branding").download(logoPath);
  if (error) return new NextResponse(null, { status: 404 });

  return new NextResponse(data, {
    headers: {
      "Content-Type": data.type || "application/octet-stream",
      "Cache-Control": "private, max-age=31536000, immutable",
      // Only ever an image: browsers mustn't guess another type from the bytes.
      "X-Content-Type-Options": "nosniff",
    },
  });
}
