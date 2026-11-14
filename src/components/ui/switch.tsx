import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

/**
 * Figma: the 48 × 28 switch in Compte list rows (Dark mode).
 * A styled native checkbox with role="switch": keyboard and screen-reader
 * behaviour come from the platform, and it works inside plain <form>s.
 */
export function Switch({ className, ...props }: Omit<ComponentProps<"input">, "type">) {
  return (
    <span className={cn("relative inline-flex h-7 w-12 shrink-0", className)}>
      <input
        type="checkbox"
        role="switch"
        className="peer absolute inset-0 z-10 cursor-pointer appearance-none rounded-pill"
        {...props}
      />
      <span
        aria-hidden
        className="pointer-events-none absolute inset-0 rounded-pill bg-line transition-colors peer-checked:bg-blue-600 peer-disabled:opacity-50 peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-blue-600"
      />
      <span
        aria-hidden
        className="pointer-events-none absolute start-[3px] top-[3px] size-[22px] rounded-pill bg-white shadow-card transition-transform peer-checked:translate-x-5 rtl:peer-checked:-translate-x-5"
      />
    </span>
  );
}
