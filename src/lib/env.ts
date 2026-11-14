import { z } from "zod";

/**
 * Environment validation.
 *
 * Public variables (NEXT_PUBLIC_*) are inlined into the browser bundle by Next.js,
 * so they must be read with literal `process.env.NAME` expressions.
 * Server-only secrets live in `server-env.ts`, which imports "server-only".
 */

const publicSchema = z.object({
  NEXT_PUBLIC_SITE_URL: z.url().default("http://localhost:3000"),
  NEXT_PUBLIC_SUPABASE_URL: z.url(),
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: z.string().min(20),
});

export type PublicEnv = z.infer<typeof publicSchema>;

export class MissingConfigurationError extends Error {
  constructor(details: string) {
    super(
      `PiloteHub+ is not configured: ${details}. Copy .env.example to .env.local and fill in the Supabase values (see README).`,
    );
    this.name = "MissingConfigurationError";
  }
}

function readPublicEnv() {
  return publicSchema.safeParse({
    NEXT_PUBLIC_SITE_URL: process.env.NEXT_PUBLIC_SITE_URL || undefined,
    NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL,
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
  });
}

/** True when the Supabase connection variables are present and well-formed. */
export function isSupabaseConfigured(): boolean {
  return readPublicEnv().success;
}

/** Returns validated public env or throws a readable configuration error. */
export function getPublicEnv(): PublicEnv {
  const parsed = readPublicEnv();
  if (!parsed.success) {
    const fields = parsed.error.issues.map((i) => i.path.join(".")).join(", ");
    throw new MissingConfigurationError(`invalid or missing ${fields}`);
  }
  return parsed.data;
}

export const publicEnvSchema = publicSchema;
