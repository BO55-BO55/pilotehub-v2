import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";
import { LinkPending } from "@/components/catalogue/link-pending";
import { cn } from "@/lib/utils";

/**
 * Figma: "Chip" — State = Default | Selected. 40 px tall pill;
 * the only fully-rounded element in the system.
 * Default: white, hairline border, ink/600 label. Selected: solid blue/600, white label.
 * Used for level filters and search facets.
 */
export function chipClasses(selected: boolean, className?: string) {
  return cn(
    "inline-flex h-chip shrink-0 items-center gap-1.5 whitespace-nowrap rounded-pill border px-4 text-label transition-colors",
    selected
      ? "border-blue-600 bg-blue-600 text-white"
      : "border-line bg-white text-ink-600 hover:bg-sky-50 hover:text-ink-900 active:bg-sky-100",
    className,
  );
}

/**
 * A chip that navigates. These are filters, not pages, so the selected one is marked
 * `aria-current="true"`. Pass `pendingLabel` to show a spinner (and a screen-reader message)
 * while the new content loads.
 */
export function ChipLink({
  selected = false,
  pendingLabel,
  className,
  children,
  ...props
}: { selected?: boolean; pendingLabel?: string; children: ReactNode } & ComponentProps<typeof Link>) {
  return (
    <Link aria-current={selected ? "true" : undefined} className={chipClasses(selected, className)} {...props}>
      {children}
      {pendingLabel ? <LinkPending label={pendingLabel} /> : null}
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
