import { NextResponse, type NextRequest } from "next/server";
import { resolveDocumentFile } from "@/lib/catalogue/files";

/**
 * "Download PDF" target. Redirects to a signed Storage URL (or the document's external link),
 * so file paths never appear in page HTML and links on the page never expire.
 * Unknown, unpublished or locked documents, and failures, go back to the document page,
 * which explains what happened.
 */
export async function GET(request: NextRequest, ctx: RouteContext<"/documents/[id]/open">) {
  const { id } = await ctx.params;
  const target = await resolveDocumentFile(id);
  const headers = { "Cache-Control": "private, no-store", "X-Robots-Tag": "noindex" };

  if (target.kind === "redirect") {
    return NextResponse.redirect(target.url, { status: 303, headers });
  }

  const page = new URL(`/documents/${encodeURIComponent(id)}`, request.url);
  if (target.kind === "error") page.searchParams.set("file", "unavailable");
  return NextResponse.redirect(page, { status: 303, headers });
}
