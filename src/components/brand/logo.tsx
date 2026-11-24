import Link from "next/link";
import { getI18n } from "@/i18n";
import { cn } from "@/lib/utils";

/**
 * Figma "Logo/Wordmark" (PH/Wordmark, 22/26 bold): the name with the "+" in primary blue.
 * The 2.0 top bars use the wordmark alone, so no logo mark is drawn.
 */
export function Wordmark({ className, size = "default" }: { className?: string; size?: "default" | "large" }) {
  return (
    <span
      className={cn(
        "inline-flex items-baseline text-ink-900",
        size === "large" ? "text-display" : "text-wordmark",
        className,
      )}
      dir="ltr"
    >
      Pilotehub<span className="text-blue-600">+</span>
    </span>
  );
}

export async function HomeLogoLink() {
  const { t, path } = await getI18n();
  return (
    <Link
      href={path("/")}
      aria-label={`${t.brand.name} — ${t.nav.home}`}
      className="inline-flex min-h-hit items-center rounded-control"
    >
      <Wordmark />
    </Link>
  );
}
