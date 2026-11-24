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

const nextConfig: NextConfig = {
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
