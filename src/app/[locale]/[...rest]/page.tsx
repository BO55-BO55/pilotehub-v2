import { notFound } from "next/navigation";

/**
 * Any path under a language that matches no page ("/fr/nimporte/quoi"). Throwing notFound() here
 * renders `[locale]/not-found.tsx` inside the normal layout, in the visitor's language. Without this
 * catch-all, an unmatched URL would get Next.js' built-in 404, because the root layout lives under a
 * dynamic segment and cannot be composed into a global 404.
 */
export default function UnmatchedPage() {
  notFound();
}
