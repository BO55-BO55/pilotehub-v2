import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";
import { cn } from "@/lib/utils";

/**
 * Figma: "Chip" — State = Default | Selected. 40 px tall pill;
 * the only fully-rounded element in the system.
 * Used for level filters, search facets and Bibliothèque tabs.
 */
function chipClasses(selected: boolean, className?: string) {
  return cn(
    "inline-flex h-chip shrink-0 items-center gap-1.5 whitespace-nowrap rounded-pill border px-4 text-label transition-colors",
    selected
      ? "border-blue-600 bg-sky-100 text-blue-700"
      : "border-line bg-white text-ink-900 hover:bg-sky-50 active:bg-sky-100",
    className,
  );
}

export function ChipLink({
  selected = false,
  className,
  children,
  ...props
}: { selected?: boolean; children: ReactNode } & ComponentProps<typeof Link>) {
  return (
    <Link aria-current={selected ? "true" : undefined} className={chipClasses(selected, className)} {...props}>
      {children}
    </Link>
  );
}

export function ChipButton({
  selected = false,
  className,
  type = "button",
  ...props
}: { selected?: boolean } & ComponentProps<"button">) {
  return <button type={type} aria-pressed={selected} className={chipClasses(selected, className)} {...props} />;
}

/** Horizontal, scrollable chip row (Figma "Filters" / "Level chips"). */
export function ChipRow({ children, label, className }: { children: ReactNode; label: string; className?: string }) {
  return (
    <div
      role="group"
      aria-label={label}
      className={cn("-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none]", className)}
    >
      {children}
    </div>
  );
}
