import Link from "next/link";
import { X } from "lucide-react";
import { AssetIcon } from "@/components/ui/asset-icon";
import { Icon } from "@/components/ui/icon";
import { getDictionary } from "@/i18n";
import { cn } from "@/lib/utils";

/**
 * Figma "Search bar" — Default (sky/50 field) and Focused (white, 2 px blue border, close icon).
 * 52 px, 14 px radius, 22 px search icon at the start.
 * A plain GET form to /search, so it works before JavaScript loads.
 *
 * `variant="active"` is the Search screen's field: drawn in the focused style and, when a
 * query is shown, with a clear control that returns to an empty search.
 */
export function SearchBar({
  id = "site-search",
  defaultValue,
  autoFocus,
  category,
  clearHref,
  variant = "default",
  size = "default",
  className,
}: {
  id?: string;
  defaultValue?: string;
  autoFocus?: boolean;
  /** Keeps the selected type filter when searching again from the Search screen. */
  category?: string;
  clearHref?: string;
  variant?: "default" | "active";
  size?: "default" | "compact";
  className?: string;
}) {
  const t = getDictionary();
  const active = variant === "active";
  return (
    <form action="/search" role="search" className={cn("group relative", className)}>
      <label htmlFor={id} className="sr-only">
        {t.search.label}
      </label>
      <AssetIcon
        name="search-22"
        className={cn(
          "pointer-events-none absolute start-4 top-1/2 -translate-y-1/2",
          active ? "text-blue-600" : "text-ink-600 group-focus-within:text-blue-600",
        )}
      />
      <input
        id={id}
        name="q"
        type="search"
        enterKeyHint="search"
        autoComplete="off"
        defaultValue={defaultValue}
        autoFocus={autoFocus}
        placeholder={t.search.placeholder}
        maxLength={120}
        className={cn(
          // The default border matches the fill (invisible, as in Figma) and is 2 px wide so the
          // focused 2 px blue border does not shift the text.
          "block w-full rounded-field border-2 ps-[3.25rem] text-body text-ink-900 placeholder:text-ink-400 transition-colors",
          "focus:border-blue-600 focus:bg-white focus:outline-none",
          "[&::-webkit-search-cancel-button]:appearance-none",
          size === "compact" ? "h-11" : "h-control",
          active ? "border-blue-600 bg-white pe-12" : "border-sky-50 bg-sky-50 pe-4",
        )}
      />
      {category ? <input type="hidden" name="category" value={category} /> : null}
      {clearHref ? (
        <Link
          href={clearHref}
          aria-label={t.search.clear}
          className="absolute end-1.5 top-1/2 flex size-10 -translate-y-1/2 items-center justify-center rounded-control text-ink-400 hover:bg-sky-50 hover:text-ink-600"
        >
          <Icon icon={X} size={20} />
        </Link>
      ) : null}
    </form>
  );
}
