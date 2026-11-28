"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import type { EnabledLocale } from "@/i18n/config";
import { isEnabledLocale } from "@/i18n/config";
import { localePath } from "@/i18n/paths";
import { getSchoolOptions } from "@/lib/catalogue/queries";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { type AccountError, type AccountFormState, PASSWORD_MAX, PASSWORD_MIN } from "./form-state";
import { accountsEnabled } from "./gate";
import { onboardingState, safeLocalNext, studentHomePath, validateSchoolChoice } from "./school";
import { readStudent } from "./student";

/**
 * Student account actions (Server Actions). Every one checks the accounts gate on the request
 * itself, talks to Supabase Auth with the user-scoped server client (publishable key + the
 * session cookie), and writes only the signed-in user's own profile, under RLS. No service-role key
 * is used anywhere in accounts.
 *
 * Messages never say whether an e-mail address has an account (sign-up and password reset answer
 * the same way either way).
 */

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function field(form: FormData, name: string): string {
  const value = form.get(name);
  return typeof value === "string" ? value : "";
}

function fail(error: AccountError, email?: string): AccountFormState {
  return { status: "error", error, ...(email ? { email } : {}) };
}

function checkLocale(locale: string): EnabledLocale {
  if (!isEnabledLocale(locale)) throw new Error("unknown locale");
  return locale;
}

/** Supabase Auth error codes → what the form says. Anything unexpected is "try again later". */
function authError(error: { code?: string; status?: number; message?: string }): AccountError {
  switch (error.code) {
    case "invalid_credentials":
      return "invalid_credentials";
    case "email_not_confirmed":
      return "email_not_confirmed";
    case "weak_password":
      return "weak_password";
    case "same_password":
      return "same_password";
    case "email_address_invalid":
      return "email_invalid";
    case "over_email_send_rate_limit":
    case "over_request_rate_limit":
      return "rate_limited";
    case "signup_disabled":
    case "email_provider_disabled":
      return "signup_closed";
    case "session_not_found":
    case "session_expired":
      return "session_missing";
  }
  if (error.status === 429) return "rate_limited";
  console.error("[accounts] auth error:", error.code ?? error.status, error.message);
  return "unavailable";
}

/** This site's origin as the visitor reached it (links in e-mails come back here). */
async function siteOrigin(): Promise<string> {
  const list = await headers();
  const host = (list.get("x-forwarded-host") ?? list.get("host") ?? "").split(",")[0].trim();
  if (!host) return process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000";
  const local = /^(localhost|127\.0\.0\.1)(:\d+)?$/.test(host);
  const proto = (list.get("x-forwarded-proto") ?? (local ? "http" : "https")).split(",")[0].trim();
  return `${proto}://${host}`;
}

function readEmail(form: FormData): string {
  return field(form, "email").trim().toLowerCase().slice(0, 254);
}

/**
 * Where a student lands after signing in: onboarding first while their choice is incomplete (keeping
 * where they were going), else the page they came for, else their own grade and section.
 */
async function landingFor(locale: EnabledLocale, supabase: Awaited<ReturnType<typeof createSupabaseServerClient>>, next: string | null) {
  const student = await readStudent(supabase);
  const options = await getSchoolOptions(locale);
  if (!student || !options.ok) return next ?? localePath(locale, "/account");
  const state = onboardingState(student.choice, options.data);
  if (state.status !== "complete") {
    return `${localePath(locale, "/onboarding")}${next ? `?${new URLSearchParams({ next })}` : ""}`;
  }
  return next ?? localePath(locale, studentHomePath(state));
}

// Sign up / sign in / sign out ------------------------------------------------------------------

export async function signUp(localeValue: string, _previous: AccountFormState, form: FormData): Promise<AccountFormState> {
  const locale = checkLocale(localeValue);
  if (!accountsEnabled()) return fail("disabled");
  const email = readEmail(form);
  const password = field(form, "password");
  if (!EMAIL_RE.test(email)) return fail("email_invalid", email);
  if (password.length < PASSWORD_MIN || password.length > PASSWORD_MAX) return fail("password_short", email);
  if (password !== field(form, "password_confirm")) return fail("password_mismatch", email);

  const supabase = await createSupabaseServerClient();
  const origin = await siteOrigin();
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: { emailRedirectTo: `${origin}${localePath(locale, "/auth/confirm")}?next=${encodeURIComponent(localePath(locale, "/onboarding"))}` },
  });
  if (error) return fail(authError(error), email);
  // A project that does not ask for e-mail confirmation signs the student in at once.
  if (data.session) redirect(localePath(locale, "/onboarding"));
  return { status: "sent", email };
}

export async function signIn(localeValue: string, _previous: AccountFormState, form: FormData): Promise<AccountFormState> {
  const locale = checkLocale(localeValue);
  if (!accountsEnabled()) return fail("disabled");
  const email = readEmail(form);
  const password = field(form, "password");
  if (!EMAIL_RE.test(email) || !password) return fail("invalid_credentials", email);

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) return fail(authError(error), email);
  redirect(await landingFor(locale, supabase, safeLocalNext(locale, field(form, "next"))));
}

export async function signOut(localeValue: string): Promise<void> {
  const locale = checkLocale(localeValue);
  if (accountsEnabled()) {
    const supabase = await createSupabaseServerClient();
    await supabase.auth.signOut({ scope: "local" });
  }
  redirect(localePath(locale, "/"));
}

// Password reset ----------------------------------------------------------------------------------

export async function requestPasswordReset(localeValue: string, _previous: AccountFormState, form: FormData): Promise<AccountFormState> {
  const locale = checkLocale(localeValue);
  if (!accountsEnabled()) return fail("disabled");
  const email = readEmail(form);
  if (!EMAIL_RE.test(email)) return fail("email_invalid", email);
  const supabase = await createSupabaseServerClient();
  const origin = await siteOrigin();
  const { error } = await supabase.auth.resetPasswordForEmail(email, {
    redirectTo: `${origin}${localePath(locale, "/auth/confirm")}?next=${encodeURIComponent(localePath(locale, "/reset-password"))}`,
  });
  // Unknown addresses get the same answer as known ones; only throttling is reported.
  if (error && authError(error) === "rate_limited") return fail("rate_limited", email);
  if (error && authError(error) !== "email_invalid") console.error("[accounts] reset request failed:", error.code ?? error.status);
  return { status: "sent", email };
}

export async function updatePassword(localeValue: string, _previous: AccountFormState, form: FormData): Promise<AccountFormState> {
  const locale = checkLocale(localeValue);
  if (!accountsEnabled()) return fail("disabled");
  const password = field(form, "password");
  if (password.length < PASSWORD_MIN || password.length > PASSWORD_MAX) return fail("password_short");
  if (password !== field(form, "password_confirm")) return fail("password_mismatch");
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase.auth.getClaims();
  if (!data?.claims?.sub) return fail("session_missing");
  const { error } = await supabase.auth.updateUser({ password });
  if (error) return fail(authError(error));
  redirect(`${localePath(locale, "/account")}?password=updated`);
}

// Onboarding: grade, then section ------------------------------------------------------------------

async function saveChoice(locale: EnabledLocale, gradeSlug: string, sectionCode: string, next: string | null): Promise<AccountFormState> {
  if (!accountsEnabled()) return fail("disabled");
  const supabase = await createSupabaseServerClient();
  const student = await readStudent(supabase);
  if (!student) return fail("session_missing");
  const options = await getSchoolOptions(locale);
  if (!options.ok) return fail("unavailable");

  const check = validateSchoolChoice(options.data, gradeSlug, sectionCode);
  if (!check.ok) {
    // Step one: a grade with sections goes on to choose one; nothing is saved yet.
    if (check.error === "section_required" && check.grade && !sectionCode) {
      const query = new URLSearchParams({ grade: check.grade.slug, ...(next ? { next } : {}) });
      redirect(`${localePath(locale, "/onboarding")}?${query}`);
    }
    return fail(check.error);
  }

  // RLS: only the signed-in user's own row can match; the database re-checks the section (23514).
  const { data, error } = await supabase
    .from("profiles")
    .update({ grade_id: check.grade.id, section_id: check.section?.id ?? null, locale })
    .eq("id", student.id)
    .select("id");
  if (error) return fail(error.code === "23514" ? "unknown_section" : "save_failed");
  if (!data || data.length !== 1) return fail("save_failed");

  redirect(next ?? localePath(locale, studentHomePath({ status: "complete", grade: check.grade, section: check.section })));
}

/** Step one of onboarding (and of changing it later): the grade. A grade without sections is saved at once. */
export async function chooseGrade(localeValue: string, _previous: AccountFormState, form: FormData): Promise<AccountFormState> {
  const locale = checkLocale(localeValue);
  return saveChoice(locale, field(form, "grade"), "", safeLocalNext(locale, field(form, "next")));
}

/** Step two, for a grade with sections: the section, saved together with the grade. */
export async function chooseSection(localeValue: string, _previous: AccountFormState, form: FormData): Promise<AccountFormState> {
  const locale = checkLocale(localeValue);
  const section = field(form, "section");
  if (!section) return fail("section_required");
  return saveChoice(locale, field(form, "grade"), section, safeLocalNext(locale, field(form, "next")));
}
