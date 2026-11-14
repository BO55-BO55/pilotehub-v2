import "server-only";
import { z } from "zod";

/**
 * Server-only secrets. Never import this module from a Client Component:
 * the "server-only" import makes the build fail if that happens.
 */
const serverSchema = z.object({
  SUPABASE_SECRET_KEY: z.string().min(20),
});

/**
 * The secret (service-role) key bypasses Row Level Security.
 * Use it only for narrowly scoped server jobs (file finalisation, scheduled
 * maintenance), never to serve a user's request on the user's behalf.
 */
export function getSupabaseSecretKey(): string {
  const parsed = serverSchema.safeParse({ SUPABASE_SECRET_KEY: process.env.SUPABASE_SECRET_KEY });
  if (!parsed.success) {
    throw new Error("SUPABASE_SECRET_KEY is missing. It is required for this server operation.");
  }
  return parsed.data.SUPABASE_SECRET_KEY;
}
