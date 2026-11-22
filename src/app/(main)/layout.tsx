import { Suspense } from "react";
import { BottomNav, BottomNavFallback } from "@/components/layout/bottom-nav";
import { getDictionary } from "@/i18n";

/**
 * Screens that carry the bottom navigation on phones and tablets (Accueil, Explorer and its
 * grade/course pages, FAQ). Search and Document use their own bottom chrome, as in Figma.
 * The active tab depends on the URL, so it streams in; the shell shows the bar without one.
 */
export default function MainLayout({ children }: LayoutProps<"/">) {
  const t = getDictionary();
  const labels = { home: t.nav.home, explore: t.nav.explore, mainLabel: t.nav.mainLabel };
  return (
    <>
      {children}
      <Suspense fallback={<BottomNavFallback labels={labels} />}>
        <BottomNav labels={labels} />
      </Suspense>
    </>
  );
}
