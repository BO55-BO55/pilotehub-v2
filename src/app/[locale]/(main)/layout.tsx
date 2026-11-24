import { Suspense } from "react";
import { BottomNav, BottomNavFallback } from "@/components/layout/bottom-nav";
import { getI18n } from "@/i18n";

/**
 * Screens that carry the bottom navigation on phones and tablets (Accueil, Explorer and its
 * grade/course pages, FAQ). Search and Document use their own bottom chrome, as in Figma.
 * The active tab depends on the URL, so it streams in; the shell shows the bar without one.
 */
export default async function MainLayout({ children }: LayoutProps<"/[locale]">) {
  const { t, path } = await getI18n();
  const nav = {
    mainLabel: t.nav.mainLabel,
    tabs: [
      { section: "home" as const, href: path("/"), label: t.nav.home },
      { section: "explore" as const, href: path("/explorer"), label: t.nav.explore },
    ],
  };
  return (
    <>
      {children}
      <Suspense fallback={<BottomNavFallback {...nav} />}>
        <BottomNav {...nav} />
      </Suspense>
    </>
  );
}
