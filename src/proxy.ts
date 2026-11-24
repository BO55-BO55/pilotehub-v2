import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { LOCALE_COOKIE, isEnabledLocale } from "@/i18n/config";
import { localePath, preferredLocale } from "@/i18n/paths";

/**
 * Next.js 16 "proxy" (formerly middleware).
 *
 * 1. Language: every page lives under /fr or /en. A URL without a locale ("/explorer/freshman",
 *    an old link, the bare domain) is redirected to the visitor's saved language or French. The
 *    redirect is temporary (307) because it depends on a cookie. The language is chosen by the
 *    visitor with the language switcher, never guessed from the browser.
 * 2. Session: refreshes the Supabase session cookie before routes render, so Server Components
 *    always see a valid session. It does NOT authorize anything: authorization happens in the
 *    data-access layer and in Postgres RLS.
 */
export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const first = pathname.split("/")[1] ?? "";

  if (!isEnabledLocale(first)) {
    const url = request.nextUrl.clone();
    const locale = preferredLocale(request.cookies.get(LOCALE_COOKIE)?.value);
    url.pathname = localePath(locale, pathname === "/" ? "/" : pathname);
    return NextResponse.redirect(url, 307);
  }

  let response = NextResponse.next({ request });

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) return response;

  const supabase = createServerClient(url, key, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        for (const { name, value } of cookiesToSet) request.cookies.set(name, value);
        response = NextResponse.next({ request });
        for (const { name, value, options } of cookiesToSet) response.cookies.set(name, value, options);
      },
    },
  });

  // Validates the JWT and refreshes it when expired. Do not remove.
  await supabase.auth.getClaims();

  return response;
}

export const config = {
  // Pages, route handlers and actions. Skips Next.js internals (_next/*, including the dev HMR
  // socket), static assets and fonts.
  matcher: [
    "/((?!_next/|favicon\\.ico|fonts/|icons/|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|woff2|txt|xml|map)$).*)",
  ],
};
