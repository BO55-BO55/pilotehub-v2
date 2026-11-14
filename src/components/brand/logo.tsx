import Link from "next/link";
import { cn } from "@/lib/utils";

/**
 * Figma "Logo/Wordmark": the existing name with the "+" in primary blue.
 * The "Logo/Mark" symbol's artwork could not be exported (Figma MCP quota), so the
 * mark is not drawn here; add it as an SVG in /public once the asset is exported.
 */
export function Wordmark({ className, size = "default" }: { className?: string; size?: "default" | "large" }) {
  return (
    <span
      className={cn(
        "inline-flex items-baseline font-bold tracking-tight text-ink-900",
        size === "large" ? "text-display" : "text-h2",
        className,
      )}
      dir="ltr"
    >
      Pilotehub<span className="text-blue-600">+</span>
    </span>
  );
}

export function HomeLogoLink() {
  return (
    <Link href="/" aria-label="Pilotehub+ home" className="inline-flex min-h-hit items-center rounded-control">
      <Wordmark />
    </Link>
  );
}
