import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { SubjectTile } from "@/components/catalogue/cards";
import { LoadFailed } from "@/components/catalogue/load-failed";
import { PageSkeleton } from "@/components/catalogue/skeletons";
import { Breadcrumbs } from "@/components/layout/breadcrumbs";
import { PageHeading } from "@/components/layout/page-heading";
import { PageShell } from "@/components/layout/page-shell";
import { TopBarPage } from "@/components/layout/top-bar";
import { EmptyState, SectionHeader } from "@/components/ui/surfaces";
import { getI18n } from "@/i18n";
import { courseHref } from "@/lib/catalogue/exams";
import { getGradeWithSubjects } from "@/lib/catalogue/queries";

export async function generateMetadata({ params }: PageProps<"/[locale]/explorer/[grade]">): Promise<Metadata> {
  const { locale, t } = await getI18n();
  const { grade } = await params;
  const result = await getGradeWithSubjects(locale, grade);
  return { title: result.ok && result.data ? result.data.grade.name : t.explorer.title };
}

/** A grade's subjects (Figma "Mobile / 03 Subjects", node 27:545). */
export default function GradePage({ params }: PageProps<"/[locale]/explorer/[grade]">) {
  return (
    <Suspense fallback={<PageSkeleton rows={6} />}>
      <GradeContent params={params} />
    </Suspense>
  );
}

async function GradeContent({ params }: Pick<PageProps<"/[locale]/explorer/[grade]">, "params">) {
  const { locale, t, path } = await getI18n();
  const { grade: gradeSlug } = await params;
  const result = await getGradeWithSubjects(locale, gradeSlug);

  if (!result.ok) {
    return (
      <>
        <TopBarPage title={t.explorer.title} backHref="/explorer" />
        <PageShell>
          <LoadFailed failure={result} />
        </PageShell>
      </>
    );
  }
  if (!result.data) notFound();

  const { grade, subjects } = result.data;
  const levelHref = `/explorer?level=${encodeURIComponent(grade.level.code)}`;

  return (
    <>
      <TopBarPage title={grade.name} backHref={levelHref} />
      <PageShell className="flex flex-col gap-4 lg:gap-6">
        <Breadcrumbs items={[{ label: grade.level.name, href: levelHref }, { label: grade.name }]} />
        <PageHeading overline={grade.level.name} title={grade.name} />

        <section aria-labelledby="subjects" className="flex flex-col gap-4">
          <SectionHeader overline={grade.name} title={t.grade.selectSubject} id="subjects" className="lg:hidden" />
          <h2 id="subjects-desktop" className="eyebrow hidden lg:block">
            {t.grade.selectSubject}
          </h2>
          {subjects.length === 0 ? (
            <EmptyState asset="book-open-36" title={t.grade.noSubjectsTitle} body={t.grade.noSubjectsBody} />
          ) : (
            <ul className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-4">
              {subjects.map((subject) => (
                <li key={subject.slug}>
                  <SubjectTile
                    href={path(courseHref(grade.slug, subject.slug, { category: "courses" }))}
                    slug={subject.slug}
                    name={subject.name}
                  />
                </li>
              ))}
            </ul>
          )}
        </section>
      </PageShell>
    </>
  );
}
