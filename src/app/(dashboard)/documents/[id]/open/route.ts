import { type NextRequest, NextResponse } from "next/server";
import { getDocumentFile } from "@/features/documents/queries";
import { DOCUMENTS_BUCKET } from "@/features/documents/storage";
import { createClient } from "@/lib/supabase/server";

/** Signed links last a minute: long enough to open, useless if copied around. */
const LINK_SECONDS = 60;

/**
 * Opens (or with `?download=1`, downloads) a document: Row Level Security decides whether the
 * signed-in user may see it, then we redirect to a short-lived signed URL for the private file.
 */
export async function GET(request: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    const login = new URL("/login", request.url);
    login.searchParams.set("next", request.nextUrl.pathname + request.nextUrl.search);
    return NextResponse.redirect(login);
  }

  const doc = /^[0-9a-f-]{36}$/i.test(id) ? await getDocumentFile(id) : null;
  if (!doc) return new NextResponse("This file doesn't exist or you don't have access to it.", { status: 404 });

  const download = request.nextUrl.searchParams.get("download") === "1";
  const { data, error } = await supabase.storage
    .from(DOCUMENTS_BUCKET)
    .createSignedUrl(doc.storage_path, LINK_SECONDS, download ? { download: doc.name } : undefined);
  if (error || !data) return new NextResponse("Couldn't open the file. Try again.", { status: 502 });

  const response = NextResponse.redirect(data.signedUrl);
  response.headers.set("Cache-Control", "private, no-store");
  return response;
}
