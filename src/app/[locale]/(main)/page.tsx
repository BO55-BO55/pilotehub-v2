import { Suspense } from "react";
import { StudentShortcut } from "@/components/account/account-ui";
import { LevelCard } from "@/components/catalogue/cards";
import { DocumentList } from "@/components/catalogue/document-list";
import { LoadFailed } from "@/components/catalogue/load-failed";
import { RowsSkeleton } from "@/components/catalogue/skeletons";
import { ListCard, ListRowLink } from "@/components/features/list-rows";
import { PageShell } from "@/components/layout/page-shell";
import { SearchBar } from "@/components/layout/search-bar";
import { TopBarHome } from "@/components/layout/top-bar";
import type { AssetIconName } from "@/components/ui/asset-icon";
import { SectionHeader } from "@/components/ui/surfaces";
import { getI18n } from "@/i18n";
import { gradeRange } from "@/lib/catalogue/labels";
import { levelHref } from "@/lib/catalogue/levels";
import { getLevels, getRecentDocuments } from "@/lib/catalogue/queries";
import { CATEGORY_CODES, type CategoryCode } from "@/lib/catalogue/types";

const CATEGORY_ICONS: Record<CategoryCode, AssetIconName> = {
  courses: "book-open-22",
  exercises: "pencil-line-22",
  exams: "clipboard-list-22",
};

/**
 * Accueil (Figma "Mobile / 01 Accueil", node 26:405).
 *
 * Kept from the design: hero, search, "Choose your level", "What to study", the document
 * list, "More" and the promise line. "Exams to practice" is personalised by the student's
 * grade in Figma; without accounts it becomes "Recently added". Community figures, "Join us"
 * and reviews depend on accounts or contributor flows and are left out of this version.
 */
export default async function HomePage() {
  const { t, path } = await getI18n();
  return (
    <>
      <TopBarHome />
      <PageShell className="flex flex-col gap-7 lg:gap-14">
        <div className="flex flex-col gap-7 lg:grid lg:grid-cols-2 lg:items-center lg:gap-12">
          <section aria-labelledby="home-title" className="flex flex-col gap-7 lg:gap-8">
            <div className="flex flex-col gap-2 lg:gap-3">
              <h1 id="home-title" className="text-h1 text-ink-900 lg:text-display">
                {t.home.title}
              </h1>
              <p className="text-body text-ink-600">{t.home.lead}</p>
            </div>
            <SearchBar />
            <Suspense fallback={null}>
              <StudentShortcut />
            </Suspense>
          </section>

          <section aria-labelledby="choose-level" className="flex flex-col gap-3">
            <SectionHeader overline={t.home.chooseLevel} id="choose-level" />
            <Suspense fallback={<RowsSkeleton count={2} height="h-24" className="lg:grid-cols-1" />}>
              <Levels />
            </Suspense>
          </section>
        </div>

        <section aria-labelledby="what-to-study" className="flex flex-col gap-3">
          <SectionHeader overline={t.home.whatToStudy} id="what-to-study" />
          <ListCard className="lg:grid lg:grid-cols-3 lg:divide-x lg:divide-y-0 rtl:lg:divide-x-reverse">
            {CATEGORY_CODES.map((code) => (
              <ListRowLink
                key={code}
                href={path(`/search?category=${code}`)}
                asset={CATEGORY_ICONS[code]}
                tile
                title={t.categories[code].label}
                subtitle={t.categories[code].hint}
              />
            ))}
          </ListCard>
        </section>

        <Suspense fallback={<RowsSkeleton count={3} />}>
          <RecentlyAdded />
        </Suspense>

        <nav aria-label={t.home.more} className="lg:hidden">
          <ListCard>
            <ListRowLink href={path("/faq")} asset="circle-help-22" title={t.nav.faq} />
          </ListCard>
        </nav>

        <p className="text-center text-caption text-ink-400">{t.brand.promise}</p>
      </PageShell>
    </>
  );
}

async function Levels() {
  const { locale, t, path } = await getI18n();
  const result = await getLevels(locale);
  if (!result.ok) return <LoadFailed failure={result} className="py-6" />;
  return (
    <ul className="grid gap-3 md:grid-cols-2 lg:grid-cols-1">
      {result.data.map((level) => (
        <li key={level.code}>
          <LevelCard
            href={path(levelHref(result.data, level.code))}
            title={level.name}
            subtitle={gradeRange(level.grades)}
          />
        </li>
      ))}
      {result.data.length === 0 ? <li className="text-body-s text-ink-600">{t.explorer.noGrades}</li> : null}
    </ul>
  );
}

/**
 * Hidden when the catalogue is empty, and when the read fails: the level list above already
 * reports an unreachable database, and Accueil should not show the same error twice.
 */
async function RecentlyAdded() {
  const { locale, t } = await getI18n();
  const result = await getRecentDocuments(locale, 6);
  if (!result.ok || result.data.length === 0) return null;
  return (
    <section aria-labelledby="recently-added" className="flex flex-col gap-3">
      <SectionHeader overline={t.home.latest} title={t.home.recentlyAdded} id="recently-added" />
      {/* Three rows on phones (as designed), six in two columns on desktop. */}
      <DocumentList
        documents={result.data}
        labelledBy="recently-added"
        className="max-lg:[&>li:nth-child(n+4)]:hidden"
      />
    </section>
  );
}
