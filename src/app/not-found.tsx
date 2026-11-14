import { SearchX } from "lucide-react";
import { ButtonLink } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/surfaces";
import { TopBarHome } from "@/components/layout/top-bar";
import { getDictionary } from "@/i18n";

export default function NotFound() {
  const t = getDictionary();
  return (
    <>
      <TopBarHome />
      <main id="main" className="mx-auto w-full max-w-(--breakpoint-sm) px-4 pt-8">
        <EmptyState
          icon={SearchX}
          title={t.states.notFoundTitle}
          body={t.states.notFoundBody}
          action={<ButtonLink href="/">{t.states.backHome}</ButtonLink>}
        />
      </main>
    </>
  );
}
