/**
 * The student-accounts gate.
 *
 * Accounts (sign-up, sign-in, onboarding, the account page and every account action) exist only
 * when `STUDENT_ACCOUNTS_PROJECT_REF` names the Supabase project the site is connected to
 * (`NEXT_PUBLIC_SUPABASE_URL`). One variable is both the switch and an interlock:
 *
 *  - unset → accounts are off (the default everywhere);
 *  - set to another project's ref → still off. Turning accounts on for an environment that still
 *    points to a shared database does nothing until its URL is changed too.
 *
 * Server-only by design: it has no `NEXT_PUBLIC_` prefix, so the browser never sees it. Static parts
 * of pages (header links) read it at build time, so changing it on Vercel takes a redeploy; actions
 * and route handlers check it on every request. See docs/accounts.md.
 */

export type AccountsGate =
  | { enabled: true; projectRef: string }
  | { enabled: false; reason: "off" | "not_configured" | "other_project" };

/** "https://abcd….supabase.co" → "abcd…"; any other host (a local or test stand-in) → its host name. */
export function supabaseProjectRef(url: string | null | undefined): string | null {
  if (!url) return null;
  try {
    const host = new URL(url).hostname.toLowerCase();
    return /^([a-z0-9]+)\.supabase\.co$/.exec(host)?.[1] ?? host;
  } catch {
    return null;
  }
}

export function accountsGateFor(supabaseUrl: string | null | undefined, allowedRef: string | null | undefined): AccountsGate {
  const wanted = allowedRef?.trim().toLowerCase();
  if (!wanted) return { enabled: false, reason: "off" };
  const actual = supabaseProjectRef(supabaseUrl);
  if (!actual) return { enabled: false, reason: "not_configured" };
  if (actual !== wanted) return { enabled: false, reason: "other_project" };
  return { enabled: true, projectRef: actual };
}

/** The gate for this deployment (server code only: the ref is not exposed to the browser). */
export function accountsGate(): AccountsGate {
  return accountsGateFor(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.STUDENT_ACCOUNTS_PROJECT_REF);
}

export function accountsEnabled(): boolean {
  return accountsGate().enabled;
}
