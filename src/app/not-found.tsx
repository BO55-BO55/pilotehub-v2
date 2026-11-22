import { SearchX } from "lucide-react";
import { PageShell } from "@/components/layout/page-shell";
import { TopBarHome } from "@/components/layout/top-bar";
import { ButtonLink } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/surfaces";
import { getDictionary } from "@/i18n";

export default function NotFound() {
  const t = getDictionary();
  return (
    <>
      <TopBarHome />
      <PageShell bottomSpace="none" className="pt-8">
        <EmptyState
          icon={SearchX}
          headingLevel="h1"
          title={t.states.notFoundTitle}
          body={t.states.notFoundBody}
          action={
            <ButtonLink href="/" variant="tonal">
              {t.states.backHome}
            </ButtonLink>
          }
        />
      </PageShell>
    </>
  );
}
