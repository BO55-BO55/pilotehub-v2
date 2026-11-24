import { NextResponse, type NextRequest } from "next/server";
import { openStoredFile, pdfResponseHeaders } from "@/lib/catalogue/files";

/**
 * The PDF's bytes for the in-site reader, streamed through our own origin.
 *
 * Why not hand the browser a signed Storage URL: the page would then reveal the storage path and
 * the Supabase address, and pdf.js would need cross-origin access to Storage. Here access is still
 * decided by the database (get_document_file + Storage's own policy, with the publishable key only),
 * the response is streamed without buffering (so it stays far below serverless body limits), and the
 * Range header is passed through for clients that ask for pieces.
 *
 * Known limit: Next removes Content-Length from route-handler responses, and pdf.js only uses byte
 * ranges when it sees one. The reader therefore streams the whole file once per opening (20 MB at
 * most, the library's upload limit) instead of fetching pieces. See docs/free-tier.md §4.
 *
 * Only stored PDFs are served here. Anything else answers 404 and the reader shows its fallback.
 */
export async function GET(request: NextRequest, ctx: RouteContext<"/[locale]/documents/[id]/file">) {
  const { id } = await ctx.params;
  const result = await openStoredFile(id, request.headers.get("range"));

  if (result.kind === "not_available") {
    return new NextResponse(null, { status: 404, headers: { "Cache-Control": "private, no-store" } });
  }
  if (result.kind === "error") {
    return new NextResponse(null, { status: 502, headers: { "Cache-Control": "private, no-store" } });
  }

  return new Response(result.upstream.body, {
    status: result.upstream.status,
    headers: pdfResponseHeaders(result.upstream.headers, result.fileName),
  });
}
