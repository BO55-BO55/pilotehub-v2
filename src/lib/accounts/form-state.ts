import type { ChoiceError } from "./school";

/** What account forms show after a Server Action (src/lib/accounts/actions.ts). */
export type AccountError =
  | "disabled"
  | "email_invalid"
  | "password_short"
  | "password_mismatch"
  | "invalid_credentials"
  | "email_not_confirmed"
  | "weak_password"
  | "same_password"
  | "rate_limited"
  | "signup_closed"
  | "session_missing"
  | "save_failed"
  | "unavailable"
  | ChoiceError;

export type AccountFormState =
  | { status: "idle" }
  | { status: "error"; error: AccountError; email?: string }
  | { status: "sent"; email: string };

export const IDLE: AccountFormState = { status: "idle" };

/** Passwords: at least 8 characters; Supabase Auth hashes at most 72 bytes (bcrypt). */
export const PASSWORD_MIN = 8;
export const PASSWORD_MAX = 72;

/** "{count} subjects" + { count: 9 } → "9 subjects" (account strings are plain text, see the dictionaries). */
export function fill(text: string, values: Record<string, string | number>): string {
  return text.replace(/\{(\w+)\}/g, (match, key: string) => (key in values ? String(values[key]) : match));
}
