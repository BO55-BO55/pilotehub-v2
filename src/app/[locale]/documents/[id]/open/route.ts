import { NextResponse, type NextRequest } from "next/server";
import { defaultLocale, isEnabledLocale } from "@/i18n/config";
import { resolveDocumentFile } from "@/lib/catalogue/files";

/**
 * "Download" target, and the way to open formats the page cannot display (Word, links…).
 * Redirects to a signed Storage URL (or the document's external link), so file paths never appear
 * in page HTML and links on the page never expire. With `?download=1` Storage answers with
 * Content-Disposition: attachment, so the browser saves the file instead of showing it.
 * Unknown, unpublished or locked documents, and failures, go back to the document page in the
 * visitor's language, which explains what happened.
 */
export async function GET(request: NextRequest, ctx: RouteContext<"/[locale]/documents/[id]/open">) {
  const { locale, id } = await ctx.params;
  const download = request.nextUrl.searchParams.get("download") === "1";
  const target = await resolveDocumentFile(id, { download });
  const headers = { "Cache-Control": "private, no-store", "X-Robots-Tag": "noindex" };

  if (target.kind === "redirect") {
    return NextResponse.redirect(target.url, { status: 303, headers });
  }

  const language = isEnabledLocale(locale) ? locale : defaultLocale;
  const page = new URL(`/${language}/documents/${encodeURIComponent(id)}`, request.url);
  if (target.kind === "error") page.searchParams.set("file", "unavailable");
  return NextResponse.redirect(page, { status: 303, headers });
}
