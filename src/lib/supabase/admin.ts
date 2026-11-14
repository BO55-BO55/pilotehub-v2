import "server-only";
import { createClient } from "@supabase/supabase-js";
import { getPublicEnv } from "@/lib/env";
import { getSupabaseSecretKey } from "@/lib/server-env";
import type { Database } from "./database.types";

/**
 * Service-role client: BYPASSES Row Level Security.
 *
 * Allowed uses (keep this list short and reviewed):
 *  - moving a validated upload from the private `incoming` bucket into `documents`
 *  - creating short-lived signed URLs AFTER the caller's access was checked with the user client
 *  - scheduled maintenance scripts
 *
 * Never use it to read or write data on behalf of a user without an explicit
 * authorization check performed with the user-scoped client first.
 */
export function createSupabaseAdminClient() {
  const env = getPublicEnv();
  return createClient<Database>(env.NEXT_PUBLIC_SUPABASE_URL, getSupabaseSecretKey(), {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
}
