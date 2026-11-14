import { ChevronLeft, Search } from "lucide-react";
import type { ReactNode } from "react";
import { HomeLogoLink } from "@/components/brand/logo";
import { IconLink } from "@/components/ui/icon-button";
import { getDictionary } from "@/i18n";

/**
 * Figma "Top bar / Home" and "Top bar / Page": 60 px tall, 44 px hit areas.
 * Home: wordmark + search shortcut. Page: back link + title + optional action.
 * The exact contents of the Home bar's right side were not readable from Figma;
 * the search shortcut follows the v1 top bar and the "search always one tap away" note.
 */
export function TopBarHome({ action }: { action?: ReactNode }) {
  const t = getDictionary();
  return (
    <header className="sticky top-0 z-30 border-b border-line bg-white/95 backdrop-blur">
      <div className="mx-auto flex h-topbar w-full max-w-(--breakpoint-sm) items-center justify-between px-4">
        <HomeLogoLink />
        <div className="flex items-center gap-1">
          {action}
          <IconLink href="/search" icon={Search} label={t.nav.search} />
        </div>
      </div>
    </header>
  );
}

export function TopBarPage({
  title,
  backHref,
  action,
}: {
  title: string;
  backHref: string;
  action?: ReactNode;
}) {
  const t = getDictionary();
  return (
    <header className="sticky top-0 z-30 border-b border-line bg-white/95 backdrop-blur">
      <div className="mx-auto flex h-topbar w-full max-w-(--breakpoint-sm) items-center gap-1 px-2">
        <IconLink href={backHref} icon={ChevronLeft} label={t.nav.back} flipInRtl />
        <h1 className="min-w-0 flex-1 truncate text-h3 text-ink-900">{title}</h1>
        {action}
      </div>
    </header>
  );
}
