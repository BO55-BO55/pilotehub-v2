"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import {
  LOCALE_COOKIE,
  LOCALE_COOKIE_MAX_AGE,
  enabledLocales,
  type EnabledLocale,
} from "@/i18n/config";
import { localePath, switchLocalePath } from "@/i18n/paths";
import { cn } from "@/lib/utils";

export type LanguageSwitcherProps = {
  locale: EnabledLocale;
  /** Accessible name of the group ("Langue" / "Language"). */
  label: string;
  names: Record<EnabledLocale, string>;
  short: Record<EnabledLocale, string>;
  className?: string;
};

/** Remembers the choice so the bare domain (and any link without a language) opens in it next time. */
function remember(locale: EnabledLocale) {
  try {
    document.cookie = `${LOCALE_COOKIE}=${locale}; path=/; max-age=${LOCALE_COOKIE_MAX_AGE}; samesite=lax`;
  } catch {
    // Cookies blocked: the URL still carries the language, only the memory is lost.
  }
}

/**
 * The current page in each language. Plain links (not buttons): they work without JavaScript, can
 * be opened in a new tab, and carry `lang` / `hreflang` so assistive technology pronounces the
 * names correctly. The current language is shown, not linked, and marked with aria-current.
 */
function Switch({
  locale,
  label,
  names,
  short,
  className,
  pathname,
  search,
}: LanguageSwitcherProps & { pathname: string | null; search: string }) {
  return (
    <div role="group" aria-label={label} className={cn("inline-flex items-center gap-0.5", className)}>
      {enabledLocales.map((target) => {
        const base = "inline-flex h-9 min-w-11 items-center justify-center rounded-pill px-3 text-label";
        if (target === locale) {
          return (
            <span
              key={target}
              lang={target}
              aria-current="true"
              aria-label={`${short[target]} (${names[target]})`}
              className={cn(base, "bg-sky-100 text-blue-700")}
            >
              <span aria-hidden>{short[target]}</span>
            </span>
          );
        }
        const href = (pathname ? switchLocalePath(pathname, target) : localePath(target, "/")) + search;
        return (
          <Link
            key={target}
            href={href}
            hrefLang={target}
            lang={target}
            prefetch={false}
            aria-label={`${short[target]} (${names[target]})`}
            onClick={() => remember(target)}
            className={cn(base, "text-ink-600 transition-colors hover:bg-sky-50 hover:text-ink-900")}
          >
            <span aria-hidden>{short[target]}</span>
          </Link>
        );
      })}
    </div>
  );
}

/** Keeps the query string (filters, search text) when switching language on the same page. */
export function LanguageSwitcher(props: LanguageSwitcherProps) {
  const pathname = usePathname();
  const search = useSearchParams()?.toString();
  return <Switch {...props} pathname={pathname} search={search ? `?${search}` : ""} />;
}

/** Same control without the current path: shown in prerendered shells until the page is hydrated. */
export function LanguageSwitcherFallback(props: LanguageSwitcherProps) {
  return <Switch {...props} pathname={null} search="" />;
}
