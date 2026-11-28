import { ChevronLeft, Info } from "lucide-react";
import type { ReactNode } from "react";
import { AccountLink } from "@/components/account/account-link";
import { HomeLogoLink } from "@/components/brand/logo";
import { AssetIconLink, IconLink } from "@/components/ui/icon-button";
import { getI18n } from "@/i18n";
import { LanguageSwitch } from "./language-switch";

/**
 * Figma "Top bar / Home" and "Top bar / Page": 60 px, 44 px hit areas, ink/900 icons.
 * Phone and tablet only: from lg the desktop SiteHeader takes over.
 *
 * Home: wordmark + language switch + info button. The design's moon (dark mode) button is not
 * included: no dark palette is designed yet. The info button opens the FAQ (no About screen
 * exists). The language switch is an addition for the French / English versions.
 */
export async function TopBarHome() {
  const { t, path } = await getI18n();
  return (
    <header className="bg-white lg:hidden">
      <div className="mx-auto flex h-topbar w-full items-center gap-1 px-4 py-2 md:max-w-2xl md:px-6">
        <HomeLogoLink />
        <div className="flex-1" />
        <LanguageSwitch />
        <AccountLink />
        <IconLink href={path("/faq")} icon={Info} label={t.nav.help} />
      </div>
    </header>
  );
}

/**
 * Back link + page title (the page's h1 on small screens) + optional action. By default the action
 * is the language switch followed by search.
 */
export async function TopBarPage({
  title,
  backHref,
  action,
}: {
  title: string;
  /** Path without a language prefix ("/explorer"); the prefix is added here. */
  backHref: string;
  action?: ReactNode;
}) {
  const { t, path } = await getI18n();
  return (
    <header className="bg-white lg:hidden">
      <div className="mx-auto flex h-topbar w-full items-center p-2 md:max-w-2xl md:px-4">
        <IconLink href={path(backHref)} icon={ChevronLeft} label={t.nav.back} flipInRtl />
        <h1 className="min-w-0 flex-1 truncate text-h3 text-ink-900">{title}</h1>
        {action === undefined ? (
          <>
            {/* Reachable from every screen on phones, not only from Accueil and Explorer. */}
            <LanguageSwitch />
            <AssetIconLink href={path("/search")} asset="search-24" label={t.nav.search} />
          </>
        ) : (
          action
        )}
      </div>
    </header>
  );
}
