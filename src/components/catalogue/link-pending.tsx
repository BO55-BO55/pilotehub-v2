"use client";

import { useLinkStatus } from "next/link";
import { cn } from "@/lib/utils";

/**
 * Pending feedback for a navigation link, rendered INSIDE the <Link> (useLinkStatus requires it).
 * While the target page is loading, the previous content would otherwise stay on screen looking
 * current. This shows a small spinner, announces "loading" to screen readers, and carries
 * `data-link-pending` so the surrounding region can dim itself with a CSS `has()` rule
 * (see CoursePage and ExplorerPage) — no shared client state needed.
 */
export function LinkPending({ label, className }: { label: string; className?: string }) {
  const { pending } = useLinkStatus();
  if (!pending) return null;
  return (
    <>
      <span
        aria-hidden
        data-link-pending
        className={cn(
          "inline-block size-3.5 shrink-0 animate-spin rounded-pill border-2 border-current border-r-transparent",
          className,
        )}
      />
      <span role="status" className="sr-only">
        {label}
      </span>
    </>
  );
}
