import type { EmailOtpType } from "@supabase/supabase-js";
import { redirect } from "next/navigation";
import { NextResponse, type NextRequest } from "next/server";
import { isEnabledLocale } from "@/i18n/config";
import { localePath } from "@/i18n/paths";
import { accountsEnabled } from "@/lib/accounts/gate";
import { safeLocalNext } from "@/lib/accounts/school";
import { createSupabaseServerClient } from "@/lib/supabase/server";

const OTP_TYPES = new Set<EmailOtpType>(["signup", "invite", "magiclink", "recovery", "email_change", "email"]);

/**
 * Where the links in Supabase Auth e-mails come back (sign-up confirmation, password reset).
 *
 * Two link styles are accepted:
 *  - `?token_hash=…&type=…` (the e-mail templates in docs/accounts.md): verified here, so the link
 *    works even when opened on another device or browser;
 *  - `?code=…` (Supabase's default templates, PKCE): exchanged for a session, which needs the
 *    browser that asked for the e-mail.
 * On success the session cookie is set and the student continues to `next` (a path of this site in
 * the same language only); otherwise to sign-in with an explanation.
 */
export async function GET(request: NextRequest, ctx: RouteContext<"/[locale]/auth/confirm">) {
  const { locale } = await ctx.params;
  if (!isEnabledLocale(locale) || !accountsEnabled()) {
    return new NextResponse(null, { status: 404, headers: { "Cache-Control": "no-store" } });
  }
  const params = request.nextUrl.searchParams;
  const next = safeLocalNext(locale, params.get("next")) ?? localePath(locale, "/account");
  const code = params.get("code");
  const tokenHash = params.get("token_hash");
  const type = params.get("type") as EmailOtpType | null;

  const supabase = await createSupabaseServerClient();
  let verified = false;
  if (code) {
    verified = !(await supabase.auth.exchangeCodeForSession(code)).error;
  } else if (tokenHash && type && OTP_TYPES.has(type)) {
    verified = !(await supabase.auth.verifyOtp({ type, token_hash: tokenHash })).error;
  }
  redirect(verified ? next : `${localePath(locale, "/sign-in")}?error=link`);
}
