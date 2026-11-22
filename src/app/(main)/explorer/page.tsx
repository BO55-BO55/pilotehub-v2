import type { Metadata } from "next";
import { Suspense } from "react";
import { Info } from "lucide-react";
import { LevelSwitcher, type LevelOption } from "@/components/catalogue/level-switcher";
import { LoadFailed } from "@/components/catalogue/load-failed";
import { RowsSkeleton } from "@/components/catalogue/skeletons";
import { PageShell } from "@/components/layout/page-shell";
import { SearchBar } from "@/components/layout/search-bar";
import { TopBarHome } from "@/components/layout/top-bar";
import { Skeleton } from "@/components/ui/surfaces";
import { Hint } from "@/components/ui/surfaces";
import { getDictionary } from "@/i18n";
import { getLevels } from "@/lib/catalogue/queries";

export const metadata: Metadata = { title: "Explorer" };

/** Explorer (Figma "Mobile / 02 Explorer", node 26:592): level chips, then the grades of that level. */
export default function ExplorerPage() {
  const t = getDictionary();
  return (
    <>
      <TopBarHome />
      <PageShell className="flex flex-col gap-5 lg:gap-6">
        <h1 className="text-h1 text-ink-900 lg:text-display">{t.explorer.title}</h1>
        <SearchBar className="lg:max-w-xl" />
        <Suspense
          fallback={
            <div className="flex flex-col gap-5">
              <div className="flex gap-2">
                <Skeleton className="h-chip w-36 rounded-pill" />
                <Skeleton className="h-chip w-32 rounded-pill" />
              </div>
              <RowsSkeleton count={3} height="h-[4.25rem]" className="md:grid-cols-2 lg:grid-cols-3" />
            </div>
          }
        >
          <Levels />
        </Suspense>
        <Hint icon={Info} className="lg:max-w-xl">
          {t.explorer.hint}
        </Hint>
      </PageShell>
    </>
  );
}

async function Levels() {
  const t = getDictionary();
  const result = await getLevels();
  if (!result.ok) return <LoadFailed failure={result} />;
  const levels: LevelOption[] = result.data.map((level) => ({
    code: level.code,
    name: level.name,
    grades: level.grades.map((grade) => ({
      slug: grade.slug,
      name: grade.name,
      subtitle: t.explorer.subjects(grade.subjectCount),
    })),
  }));
  return (
    <LevelSwitcher
      levels={levels}
      labels={{ levels: t.explorer.levels, selectGrade: t.explorer.selectGrade, noGrades: t.explorer.noGrades }}
    />
  );
}
