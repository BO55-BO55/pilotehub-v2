import { ChevronLeft, Info } from "lucide-react";
import type { ReactNode } from "react";
import { HomeLogoLink } from "@/components/brand/logo";
import { AssetIconLink, IconLink } from "@/components/ui/icon-button";
import { getDictionary } from "@/i18n";

/**
 * Figma "Top bar / Home" and "Top bar / Page": 60 px, 44 px hit areas, ink/900 icons.
 * Phone and tablet only: from lg the desktop SiteHeader takes over.
 *
 * Home: wordmark + info button. The design's moon (dark mode) button is not included:
 * no dark palette is designed yet. The info button opens the FAQ (no About screen exists).
 */
export function TopBarHome() {
  const t = getDictionary();
  return (
    <header className="bg-white lg:hidden">
      <div className="mx-auto flex h-topbar w-full items-center gap-1 px-4 py-2 md:max-w-2xl md:px-6">
        <HomeLogoLink />
        <div className="flex-1" />
        <IconLink href="/faq" icon={Info} label={t.nav.help} />
      </div>
    </header>
  );
}

/** Back link + page title (the page's h1 on small screens) + optional action, search by default. */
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
    <header className="bg-white lg:hidden">
      <div className="mx-auto flex h-topbar w-full items-center p-2 md:max-w-2xl md:px-4">
        <IconLink href={backHref} icon={ChevronLeft} label={t.nav.back} flipInRtl />
        <h1 className="min-w-0 flex-1 truncate text-h3 text-ink-900">{title}</h1>
        {action === undefined ? <AssetIconLink href="/search" asset="search-24" label={t.nav.search} /> : action}
      </div>
    </header>
  );
}
