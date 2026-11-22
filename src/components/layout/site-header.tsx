import { Suspense } from "react";
import { HomeLogoLink } from "@/components/brand/logo";
import { getDictionary } from "@/i18n";
import { DesktopNavLinks, DesktopNavLinksFallback } from "./desktop-nav-links";
import { SearchBar } from "./search-bar";

/**
 * Desktop header (lg and up). Figma 2.0 is phone-only, so this adapts the phone chrome for
 * wide screens, following the structure of the v1 desktop draft (frame 14:52): wordmark,
 * section links and a search field in one row. The bottom navigation is hidden at this size.
 */
export function SiteHeader() {
  const t = getDictionary();
  const nav = {
    label: t.nav.mainLabel,
    links: [
      { href: "/", label: t.nav.home },
      { href: "/explorer", label: t.nav.explore },
      { href: "/faq", label: t.nav.faq },
    ],
  };
  return (
    <header className="sticky top-0 z-40 hidden border-b border-line bg-white/95 backdrop-blur lg:block">
      <div className="mx-auto flex h-header w-full max-w-6xl items-center gap-8 px-8">
        <HomeLogoLink />
        <Suspense fallback={<DesktopNavLinksFallback {...nav} />}>
          <DesktopNavLinks {...nav} />
        </Suspense>
        <SearchBar id="header-search" size="compact" className="ms-auto w-80" />
      </div>
    </header>
  );
}
