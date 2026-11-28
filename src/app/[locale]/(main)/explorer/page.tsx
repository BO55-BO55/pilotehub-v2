import type { Metadata } from "next";
import { Suspense } from "react";
import { Info } from "lucide-react";
import { StudentShortcut } from "@/components/account/account-ui";
import { GradeRow } from "@/components/catalogue/cards";
import { LoadFailed } from "@/components/catalogue/load-failed";
import { RowsSkeleton } from "@/components/catalogue/skeletons";
import { PageShell } from "@/components/layout/page-shell";
import { SearchBar } from "@/components/layout/search-bar";
import { TopBarHome } from "@/components/layout/top-bar";
import { ChipLink, ChipRow } from "@/components/ui/chip";
import { Hint, Skeleton } from "@/components/ui/surfaces";
import { getI18n } from "@/i18n";
import { levelHref, selectedLevel } from "@/lib/catalogue/levels";
import { getLevels } from "@/lib/catalogue/queries";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t.explorer.title };
}

/**
 * Explorer (Figma "Mobile / 02 Explorer", node 26:592): level chips, then the grades of that level.
 * The level is part of the URL (`?level=secondaire`) and rendered on the server, so the chips are
 * plain links: back/forward, refresh and sharing always agree with what is on screen.
 */
export default async function ExplorerPage({ searchParams }: PageProps<"/[locale]/explorer">) {
  const { t } = await getI18n();
  return (
    <>
      <TopBarHome />
      <PageShell className="flex flex-col gap-5 lg:gap-6">
        <h1 className="text-h1 text-ink-900 lg:text-display">{t.explorer.title}</h1>
        <SearchBar className="lg:max-w-xl" />
        <Suspense fallback={null}>
          <StudentShortcut className="lg:max-w-xl" />
        </Suspense>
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
          <Levels searchParams={searchParams} />
        </Suspense>
        <Hint icon={Info} className="lg:max-w-xl">
          {t.explorer.hint}
        </Hint>
      </PageShell>
    </>
  );
}

async function Levels({ searchParams }: Pick<PageProps<"/[locale]/explorer">, "searchParams">) {
  const { locale, t, path } = await getI18n();
  const result = await getLevels(locale);
  if (!result.ok) return <LoadFailed failure={result} />;

  const selected = selectedLevel(result.data, (await searchParams).level);

  return (
    <div className="group/levels flex flex-col gap-5">
      <ChipRow label={t.explorer.levels}>
        {result.data.map((level) => (
          <ChipLink
            key={level.code}
            href={path(levelHref(result.data, level.code))}
            selected={level.code === selected?.code}
            scroll={false}
            pendingLabel={t.states.loading}
          >
            {level.name}
          </ChipLink>
        ))}
      </ChipRow>

      {selected ? (
        <section
          aria-labelledby="grades"
          className="flex flex-col gap-3 transition-opacity group-has-[[data-link-pending]]/levels:opacity-50"
        >
          <h2 id="grades" className="eyebrow">
            {t.explorer.selectGrade}
          </h2>
          {selected.grades.length === 0 ? (
            <p className="text-body-s text-ink-600">{t.explorer.noGrades}</p>
          ) : (
            <ul className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
              {selected.grades.map((grade) => (
                <li key={grade.slug}>
                  <GradeRow
                    href={path(`/explorer/${grade.slug}`)}
                    title={grade.name}
                    // A grade with sections first asks for one, so it says how many there are.
                    subtitle={grade.sectionCount > 0 ? t.explorer.sections(grade.sectionCount) : t.explorer.subjects(grade.subjectCount)}
                  />
                </li>
              ))}
            </ul>
          )}
        </section>
      ) : (
        <p className="text-body-s text-ink-600">{t.explorer.noGrades}</p>
      )}
    </div>
  );
}
