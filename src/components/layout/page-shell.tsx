import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/**
 * Content column.
 *  - Phones: full width with the Figma 16 px side margins.
 *  - Tablets (md): a 672 px column, still with the mobile chrome.
 *  - Desktop (lg+): up to 1152 px (`wide`) or 768 px (`narrow`) under the desktop header.
 *
 * `bottomSpace` reserves room for what is fixed to the bottom of a phone screen:
 * the bottom navigation, or a page's sticky action bar (Document).
 */
export function PageShell({
  children,
  className,
  width = "wide",
  bottomSpace = "nav",
}: {
  children: ReactNode;
  className?: string;
  width?: "wide" | "narrow";
  bottomSpace?: "nav" | "action-bar" | "none";
}) {
  return (
    <main
      id="main"
      tabIndex={-1}
      className={cn(
        "mx-auto w-full px-4 pt-2 outline-none md:max-w-2xl md:px-6 lg:px-8 lg:pt-8 lg:pb-16",
        width === "wide" ? "lg:max-w-6xl" : "lg:max-w-3xl",
        bottomSpace === "nav" && "pb-[calc(var(--spacing-bottomnav)+env(safe-area-inset-bottom)+1.5rem)]",
        bottomSpace === "action-bar" && "pb-[calc(6.5rem+env(safe-area-inset-bottom))]",
        bottomSpace === "none" && "pb-8",
        className,
      )}
    >
      {children}
    </main>
  );
}
