import "server-only";
import { isSupabaseConfigured } from "@/lib/env";
import { createSupabasePublicClient } from "@/lib/supabase/public";
import { isDocumentId } from "./queries";

/**
 * Resolves where a visitor's "Open" click should go. Not cached: signed URLs are per click.
 *
 * Access is decided by the database: get_document_file() only answers for documents the
 * caller may read, and Storage re-checks its own policy before signing. The publishable key
 * is enough; the service-role key is never used here.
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
  external_url: string | null;
};

/**
 * Signed URLs stay valid for an hour so a browser's PDF viewer can keep loading pages
 * (range requests) while a student reads. The URL only works for this one file.
 */
const SIGNED_URL_SECONDS = 60 * 60;

export async function resolveDocumentFile(id: string): Promise<DocumentFileTarget> {
  if (!isDocumentId(id)) return { kind: "not_available" };
  if (!isSupabaseConfigured()) return { kind: "error" };

  try {
    const db = createSupabasePublicClient();
    const { data, error } = await db.rpc("get_document_file", { p_document_id: id });
    if (error) throw new Error(error.message);
    const row = ((data as FileRow[] | null) ?? [])[0];
    if (!row) return { kind: "not_available" };

    let url: string | null = null;
    if (row.bucket && row.object_path) {
      const signed = await db.storage.from(row.bucket).createSignedUrl(row.object_path, SIGNED_URL_SECONDS);
      if (signed.error) throw new Error(signed.error.message);
      url = signed.data.signedUrl;
    } else if (row.external_url) {
      url = row.external_url;
    }
    if (!url) return { kind: "not_available" };

    // Anonymous usage count for administrators; never blocks the visitor.
    const event = await db.rpc("record_document_event", { p_document_id: id, p_event: "download" });
    if (event.error) console.warn(`[catalogue] could not record a download for ${id}: ${event.error.message}`);

    return { kind: "redirect", url };
  } catch (error) {
    console.error(`[catalogue] opening document ${id} failed:`, error instanceof Error ? error.message : error);
    return { kind: "error" };
  }
}
