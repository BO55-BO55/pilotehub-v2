import type { LucideIcon, LucideProps } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * Figma icon spec: 24 px, 1.75 px round stroke. The Figma icon names match
 * Lucide names (circle-check, layout-dashboard, trash-2…), so Lucide is used directly.
 *
 * `flipInRtl` mirrors directional icons (chevrons, arrows) in right-to-left layouts.
 */
export function Icon({
  icon: Glyph,
  size = 24,
  flipInRtl = false,
  className,
  ...props
}: { icon: LucideIcon; flipInRtl?: boolean } & LucideProps) {
  return (
    <Glyph
      aria-hidden
      size={size}
      strokeWidth={1.75}
      absoluteStrokeWidth={false}
      className={cn("shrink-0", flipInRtl && "rtl:-scale-x-100", className)}
      {...props}
    />
  );
}
