import { Suspense } from "react";
import { AccountLink } from "@/components/account/account-link";
import { HomeLogoLink } from "@/components/brand/logo";
import { getI18n } from "@/i18n";
import { DesktopNavLinks, DesktopNavLinksFallback } from "./desktop-nav-links";
import { LanguageSwitch } from "./language-switch";
import { SearchBar } from "./search-bar";

/**
 * Desktop header (lg and up). Figma 2.0 is phone-only, so this adapts the phone chrome for
 * wide screens, following the structure of the v1 desktop draft (frame 14:52): wordmark,
 * section links, language switch and a search field in one row. The bottom navigation is hidden
 * at this size.
 */
export async function SiteHeader() {
  const { t, path } = await getI18n();
  const nav = {
    label: t.nav.mainLabel,
    links: [
      { section: "home" as const, href: path("/"), label: t.nav.home },
      { section: "explore" as const, href: path("/explorer"), label: t.nav.explore },
      { section: "faq" as const, href: path("/faq"), label: t.nav.faq },
    ],
  };
  return (
    <header className="sticky top-0 z-40 hidden border-b border-line bg-white/95 backdrop-blur lg:block">
      <div className="mx-auto flex h-header w-full max-w-6xl items-center gap-6 px-8">
        <HomeLogoLink />
        <Suspense fallback={<DesktopNavLinksFallback {...nav} />}>
          <DesktopNavLinks {...nav} />
        </Suspense>
        <div className="ms-auto flex items-center gap-4">
          <LanguageSwitch />
          <SearchBar id="header-search" size="compact" className="w-72" />
          <AccountLink />
        </div>
      </div>
    </header>
  );
}
