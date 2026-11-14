import { Search } from "lucide-react";
import { Icon } from "@/components/ui/icon";
import { getDictionary } from "@/i18n";
import { cn } from "@/lib/utils";

/**
 * Figma "Search bar" (Default | Focused): 52 px, 12 px radius, search icon at the start.
 * A plain GET form to /search, so it works before JavaScript loads.
 */
export function SearchBar({
  defaultValue,
  autoFocus,
  className,
}: {
  defaultValue?: string;
  autoFocus?: boolean;
  className?: string;
}) {
  const t = getDictionary();
  return (
    <form action="/search" role="search" className={cn("relative", className)}>
      <label htmlFor="site-search" className="sr-only">
        {t.search.label}
      </label>
      <Icon
        icon={Search}
        className="pointer-events-none absolute start-4 top-1/2 -translate-y-1/2 text-ink-600"
      />
      <input
        id="site-search"
        name="q"
        type="search"
        enterKeyHint="search"
        autoComplete="off"
        defaultValue={defaultValue}
        autoFocus={autoFocus}
        placeholder={t.search.placeholder}
        maxLength={120}
        className="block h-control w-full rounded-control border border-line bg-white ps-12 pe-4 text-body text-ink-900 placeholder:text-ink-400 transition-colors focus:border-blue-600 focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-200"
      />
    </form>
  );
}
