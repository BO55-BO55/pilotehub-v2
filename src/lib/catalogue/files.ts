import "server-only";
import { isSupabaseConfigured } from "@/lib/env";
import { createSupabasePublicClient } from "@/lib/supabase/public";
import { isDocumentId } from "./queries";

/**
 * Resolves a document's file for visitors. Not cached: signed URLs are per request.
 *
 * Access is decided by the database: get_document_file() only answers for documents the
 * caller may read, and Storage re-checks its own policy before signing. The publishable key
 * is enough; the service-role key is never used here.
 *
 * Two ways out, both server-side:
 *  - resolveDocumentFile(): a signed URL to redirect to (downloads, non-PDF formats, links);
 *  - openStoredFile(): the file's bytes, streamed through our own origin for the in-site PDF
 *    reader. The browser then only ever sees `/{locale}/documents/{id}/file`, never a storage
 *    path or a Supabase URL, and pdf.js needs no cross-origin (CORS) access to Storage.
 */
export type DocumentFileTarget =
  | { kind: "redirect"; url: string }
  /** Unknown, unpublished or locked: the document page explains which. */
  | { kind: "not_available" }
  /** Supabase is unreachable or not configured. */
  | { kind: "error" };

type FileRow = {
  bucket: string | null;
  object_path: string | null;
  file_name: string | null;
  file_type: string | null;
  external_url: string | null;
};

/** Where a document's content lives, with a URL only this server uses (or redirects to). */
type Source =
  | { kind: "stored"; url: string; fileName: string | null; fileType: string | null }
  | { kind: "external"; url: string }
  | { kind: "not_available" }
  | { kind: "error" };

/**
 * Signed URLs stay valid for an hour so a browser's PDF viewer can keep loading pages
 * (range requests) while a student reads. The URL only works for this one file.
 */
const SIGNED_URL_SECONDS = 60 * 60;

async function resolveSource(id: string, options: { download?: boolean } = {}): Promise<Source> {
  if (!isDocumentId(id)) return { kind: "not_available" };
  if (!isSupabaseConfigured()) return { kind: "error" };

  try {
    const db = createSupabasePublicClient();
    const { data, error } = await db.rpc("get_document_file", { p_document_id: id });
    if (error) throw new Error(error.message);
    const row = ((data as FileRow[] | null) ?? [])[0];
    if (!row) return { kind: "not_available" };

    if (row.bucket && row.object_path) {
      // `download` makes Storage answer with Content-Disposition: attachment (a real download,
      // named after the original file) instead of letting the browser display the file.
      const signed = await db.storage
        .from(row.bucket)
        .createSignedUrl(row.object_path, SIGNED_URL_SECONDS, options.download ? { download: row.file_name ?? true } : undefined);
      if (signed.error) throw new Error(signed.error.message);
      return { kind: "stored", url: signed.data.signedUrl, fileName: row.file_name, fileType: row.file_type };
    }
    if (row.external_url) return { kind: "external", url: row.external_url };
    return { kind: "not_available" };
  } catch (error) {
    console.error(`[catalogue] opening document ${id} failed:`, error instanceof Error ? error.message : error);
    return { kind: "error" };
  }
}

/** Counts a view or download for administrators. Anonymous; never blocks or fails the visitor. */
async function recordEvent(id: string, event: "download" | "preview") {
  try {
    const result = await createSupabasePublicClient().rpc("record_document_event", { p_document_id: id, p_event: event });
    if (result.error) console.warn(`[catalogue] could not record ${event} for ${id}: ${result.error.message}`);
  } catch (error) {
    console.warn(`[catalogue] could not record ${event} for ${id}:`, error instanceof Error ? error.message : error);
  }
}

/** Redirect target for "Download" (`download: true`) and for formats the page cannot display. */
export async function resolveDocumentFile(id: string, options: { download?: boolean } = {}): Promise<DocumentFileTarget> {
  const source = await resolveSource(id, options);
  if (source.kind === "stored" || source.kind === "external") {
    await recordEvent(id, "download");
    return { kind: "redirect", url: source.url };
  }
  return source;
}

export type StoredFileResult =
  | { kind: "ok"; upstream: Response; fileName: string | null }
  /** Unknown, locked, not a stored PDF, or Storage no longer has the object. */
  | { kind: "not_available" }
  | { kind: "error" };

/** How long a reader waits for Storage before giving up (a slow response must not hang a function). */
const UPSTREAM_TIMEOUT_MS = 20_000;

/**
 * The bytes of a stored PDF, for the in-site reader. `range` is the browser's Range header,
 * passed through so pdf.js can fetch a large file in small pieces. Only PDFs are served this
 * way; other formats are downloaded, links are followed.
 */
export async function openStoredFile(id: string, range: string | null): Promise<StoredFileResult> {
  const source = await resolveSource(id);
  if (source.kind === "error") return source;
  if (source.kind !== "stored" || source.fileType !== "pdf") return { kind: "not_available" };

  try {
    const upstream = await fetch(source.url, {
      headers: range ? { Range: range } : undefined,
      cache: "no-store",
      signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
    });
    if (upstream.status === 404 || upstream.status === 400) return { kind: "not_available" };
    if (!upstream.ok && upstream.status !== 416) {
      console.error(`[catalogue] Storage answered ${upstream.status} for document ${id}`);
      return { kind: "error" };
    }
    // One "read" is counted per opening (the first byte range), not once per range request.
    if (!range || /^bytes=0-/.test(range)) await recordEvent(id, "preview");
    return { kind: "ok", upstream, fileName: source.fileName };
  } catch (error) {
    console.error(`[catalogue] streaming document ${id} failed:`, error instanceof Error ? error.message : error);
    return { kind: "error" };
  }
}

/** Storage-safe name for Content-Disposition: ASCII letters, digits, space, dot, dash, underscore, brackets. */
function safeFileName(name: string | null): string {
  const base = (name ?? "document.pdf").replace(/[^A-Za-z0-9 ._()-]+/g, "_").trim() || "document.pdf";
  return /\.pdf$/i.test(base) ? base : `${base}.pdf`;
}

/**
 * Response headers for the reader's file route: what the PDF needs (type, length, ranges) from
 * Storage's answer, and what we decide ourselves (inline display, no sniffing, browser-only cache).
 * Pure function: see tests/unit/catalogue.test.ts.
 */
export function pdfResponseHeaders(upstream: Headers, fileName: string | null): Headers {
  const headers = new Headers();
  for (const name of ["content-range", "accept-ranges", "etag", "last-modified"]) {
    const value = upstream.get(name);
    if (value) headers.set(name, value);
  }
  // A compressed upstream body is decoded by fetch(), so its Content-Length would be wrong.
  // (Next drops Content-Length when it sends route-handler responses anyway; it is kept here so the
  // function stays correct on its own and for hosts that preserve it.)
  if (!upstream.get("content-encoding")) {
    const length = upstream.get("content-length");
    if (length) headers.set("content-length", length);
  }
  headers.set("content-type", "application/pdf");
  headers.set("content-disposition", `inline; filename="${safeFileName(fileName)}"`);
  headers.set("x-content-type-options", "nosniff");
  headers.set("cache-control", "private, max-age=300");
  headers.set("x-robots-tag", "noindex");
  return headers;
}
