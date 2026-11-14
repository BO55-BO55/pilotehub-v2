import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/**
 * Content column. Mobile-first: 16 px side margins (Figma), max 480 px wide.
 * Desktop layouts are not designed yet, so wider screens get the centred mobile
 * column (documented in docs/design-decisions.md). Widen via `wide` per page later.
 */
export function PageShell({
  children,
  className,
  wide = false,
  withBottomNav = true,
}: {
  children: ReactNode;
  className?: string;
  wide?: boolean;
  withBottomNav?: boolean;
}) {
  return (
    <main
      id="main"
      className={cn(
        "mx-auto w-full px-4 pt-2",
        wide ? "max-w-(--breakpoint-lg)" : "max-w-(--breakpoint-sm)",
        withBottomNav ? "pb-[calc(var(--spacing-bottomnav)+env(safe-area-inset-bottom)+1.5rem)]" : "pb-8",
        className,
      )}
    >
      {children}
    </main>
  );
}
