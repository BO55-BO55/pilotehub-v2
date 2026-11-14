import { BottomNav } from "@/components/layout/bottom-nav";
import { getDictionary } from "@/i18n";

/** Screens that carry the 4-tab bottom navigation (Accueil, Explorer, Bibliothèque, Compte). */
export default function MainLayout({ children }: LayoutProps<"/">) {
  const t = getDictionary();
  return (
    <>
      {children}
      <BottomNav labels={t.nav} />
    </>
  );
}
