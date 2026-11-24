import type { Metadata } from "next";
import { Suspense } from "react";
import { CircleHelp } from "lucide-react";
import { FaqList } from "@/components/catalogue/faq-list";
import { LoadFailed } from "@/components/catalogue/load-failed";
import { RowsSkeleton } from "@/components/catalogue/skeletons";
import { PageHeading } from "@/components/layout/page-heading";
import { PageShell } from "@/components/layout/page-shell";
import { TopBarPage } from "@/components/layout/top-bar";
import { EmptyState } from "@/components/ui/surfaces";
import { getI18n } from "@/i18n";
import { getFaq } from "@/lib/catalogue/queries";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t.faq.title };
}

/**
 * FAQ (Figma "Mobile / 10 FAQ", node 28:1159). Entries come from `faq_items` (published, one set
 * per language: `locale = 'fr'` or `'en'`), managed in the Supabase dashboard; the Figma copy is
 * marked as a draft, so none is hard-coded.
 */
export default async function FaqPage() {
  const { t } = await getI18n();
  return (
    <>
      <TopBarPage title={t.faq.title} backHref="/" />
      <PageShell width="narrow" className="flex flex-col gap-3 lg:gap-8">
        <PageHeading title={t.faq.title} lead={t.faq.lead} />
        <Suspense fallback={<RowsSkeleton count={4} height="h-14" className="lg:grid-cols-1" />}>
          <Questions />
        </Suspense>
      </PageShell>
    </>
  );
}

async function Questions() {
  const { locale, t } = await getI18n();
  const result = await getFaq(locale);
  if (!result.ok) return <LoadFailed failure={result} />;
  if (result.data.length === 0) {
    // No FAQ empty state is designed; it reuses the empty-state pattern with the help icon.
    return <EmptyState icon={CircleHelp} title={t.faq.emptyTitle} body={t.faq.emptyBody} />;
  }
  return <FaqList items={result.data} />;
}
