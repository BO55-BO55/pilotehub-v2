import type { NextConfig } from "next";

/**
 * Security headers applied to every response. A strict Content-Security-Policy
 * (with nonces) is planned once the PDF viewer and Supabase origins are final;
 * see docs/security.md.
 */
const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), interest-cohort=()" },
  { key: "Strict-Transport-Security", value: "max-age=31536000; includeSubDomains" },
];

/**
 * TEST ONLY: the browser tests of student accounts (tests/e2e/accounts.e2e.test.ts) use a second build
 * connected to a fake Supabase that lives inside the test server (scripts/build-accounts-e2e.mjs). It
 * goes to its own folder, so the normal build (and the other browser tests) are untouched.
 */
const accountsE2EBuild = process.env.PILOTEHUB_ACCOUNTS_E2E === "1";

const nextConfig: NextConfig = {
  ...(accountsE2EBuild ? { distDir: ".next/accounts-e2e", typescript: { tsconfigPath: "tsconfig.accounts-e2e.json" } } : {}),
  // Next.js 16 defaults: cached public pages become part of the static shell,
  // per-user content streams behind <Suspense>. This keeps serverless invocations
  // (a Vercel Hobby limit) low for the public catalogue.
  cacheComponents: true,
  partialPrefetching: true,
  cacheLife: {
    // Catalogue reads (src/lib/catalogue/queries.ts). Content is edited directly in Supabase, so
    // browsers may reuse a page for only 30 s (the minimum Next.js allows; the "minutes" preset
    // keeps it for 5), and the server refreshes it in the background after 60 s.
    catalogue: { stale: 30, revalidate: 60, expire: 60 * 60 },
  },
  experimental: {
    // Keep the client router from sharing one cache entry between URLs of the same route.
    //
    // With this on (the 16.4 default) the router reuses a page's cached content for any URL unless
    // the server saw the page read the URL's params. Our pages read them inside <Suspense> children,
    // which keeps the static shell but happens after the server stops watching, so the router
    // believed /explorer/g/s/exercises and /explorer/g/s/exams were the same page as
    // /explorer/g/s: after Home → grade → subject, switching tabs changed only the address bar.
    // Direct loads were fine, which is why it went unnoticed. Regression test:
    // tests/e2e/course-navigation.e2e.test.ts (`npm run test:e2e`). Re-check it before removing this.
    varyParams: false,
  },
  poweredByHeader: false,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
};

export default nextConfig;
