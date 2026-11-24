import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { CategoryTabs } from "@/components/catalogue/category-tabs";
import { DocumentList } from "@/components/catalogue/document-list";
import { ExamFilters } from "@/components/catalogue/exam-filters";
import { LoadFailed } from "@/components/catalogue/load-failed";
import { PageSkeleton } from "@/components/catalogue/skeletons";
import { Breadcrumbs } from "@/components/layout/breadcrumbs";
import { PageHeading } from "@/components/layout/page-heading";
import { PageShell } from "@/components/layout/page-shell";
import { TopBarPage } from "@/components/layout/top-bar";
import { ButtonLink } from "@/components/ui/button";
import { EmptyState, SectionHeader } from "@/components/ui/surfaces";
import { getI18n } from "@/i18n";
import { localePath } from "@/i18n/paths";
import {
  courseHref,
  examTypeOptions,
  groupExamsByTerm,
  parseCourseSelection,
  selectDocuments,
} from "@/lib/catalogue/exams";
import { getCourse, getCourseDocuments } from "@/lib/catalogue/queries";
import type { DocumentSummary } from "@/lib/catalogue/types";

type Props = PageProps<"/[locale]/explorer/[grade]/[subject]/[[...category]]">;

export async function generateMetadata({ params, searchParams }: Props): Promise<Metadata> {
  const { locale, t } = await getI18n();
  const { grade, subject, category } = await params;
  const selection = parseCourseSelection(category, await searchParams);
  const result = await getCourse(locale, grade, subject);
  if (!result.ok || !result.data || !selection) return { title: t.explorer.title };
  const { grade: g, subject: s, description } = result.data;
  return {
    title: `${s.name} · ${g.name} — ${t.categories[selection.category].label}`,
    description: description ?? undefined,
    // /explorer/g/s and /explorer/g/s/courses show the same list: one canonical address.
    alternates: { canonical: localePath(locale, courseHref(g.slug, s.slug, selection)) },
  };
}

/**
 * A course: one subject in one grade, its documents grouped by category (Figma node 27:662).
 *
 * What is shown is a pure function of the URL — tab from the path, exam trimester / type from the
 * query (see lib/catalogue/exams.ts). There is no client state: tabs and filters are links, so
 * back/forward, refresh and shared links cannot disagree with the screen. While a link's target
 * loads, its spinner appears and the list dims (`data-link-pending`) instead of silently showing the
 * previous selection as if it were current.
 */
export default function CoursePage({ params, searchParams }: Props) {
  return (
    <Suspense fallback={<PageSkeleton rows={4} />}>
      <CourseContent params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function CourseContent({ params, searchParams }: Pick<Props, "params" | "searchParams">) {
  const { locale, t, path } = await getI18n();
  const { grade: gradeSlug, subject: subjectSlug, category } = await params;
  const selection = parseCourseSelection(category, await searchParams);
  if (!selection) notFound();

  const course = await getCourse(locale, gradeSlug, subjectSlug);
  if (!course.ok) {
    return (
      <>
        <TopBarPage title={t.explorer.title} backHref={`/explorer/${gradeSlug}`} />
        <PageShell>
          <LoadFailed failure={course} />
        </PageShell>
      </>
    );
  }
  if (!course.data) notFound();

  const { grade, subject, description } = course.data;
  const documents = await getCourseDocuments(locale, grade.id, subject.id);
  const gradeHref = `/explorer/${grade.slug}`;
  const levelHref = `/explorer?level=${encodeURIComponent(grade.level.code)}`;
  const all = documents.ok ? documents.data : [];
  const shown = selectDocuments(all, selection);
  const isExams = selection.category === "exams";
  const hasExams = all.some((doc) => doc.categoryCode === "exams");

  return (
    <>
      <TopBarPage title={subject.name} backHref={gradeHref} />
      <PageShell className="flex flex-col gap-4 lg:gap-6">
        <Breadcrumbs
          items={[
            { label: grade.level.name, href: levelHref },
            { label: grade.name, href: gradeHref },
            { label: subject.name },
          ]}
        />
        <PageHeading overline={grade.name} title={subject.name} lead={description} />
        {description ? <p className="text-body-s text-ink-600 lg:hidden">{description}</p> : null}

        <div className="group/course flex flex-col gap-4 lg:gap-6">
          <CategoryTabs gradeSlug={grade.slug} subjectSlug={subject.slug} current={selection.category} className="lg:max-w-lg" />

          {isExams && hasExams ? (
            <ExamFilters
              gradeSlug={grade.slug}
              subjectSlug={subject.slug}
              selection={selection}
              typeCodes={examTypeOptions(all)}
              typeNames={Object.fromEntries(all.map((doc) => [doc.typeCode, doc.typeName]))}
            />
          ) : null}

          <section
            aria-label={t.categories[selection.category].label}
            className="flex flex-col gap-4 transition-opacity group-has-[[data-link-pending]]/course:opacity-50"
          >
            {!documents.ok ? (
              <LoadFailed failure={documents} />
            ) : shown.length === 0 && isExams && hasExams ? (
              <EmptyState
                asset="search-36"
                title={t.exams.noMatchTitle}
                body={t.exams.noMatchBody}
                action={
                  <ButtonLink href={path(courseHref(grade.slug, subject.slug, { category: "exams" }))} variant="tonal">
                    {t.exams.reset}
                  </ButtonLink>
                }
              />
            ) : shown.length === 0 ? (
              <EmptyState
                asset="book-open-36"
                title={t.course.emptyTitle}
                body={t.course.emptyBody}
                action={
                  <ButtonLink href={path(gradeHref)} variant="tonal">
                    {t.course.allSubjects}
                  </ButtonLink>
                }
              />
            ) : isExams ? (
              <ExamList documents={shown} term={selection.term} />
            ) : (
              <>
                <SectionHeader overline={t.categories[selection.category].section} id="documents" />
                <DocumentList documents={shown} labelledBy="documents" />
              </>
            )}
          </section>
        </div>
      </PageShell>
    </>
  );
}

/**
 * Exams grouped under their trimester ("1er trimestre", "2ème trimestre", …). When no exam has a
 * trimester yet, the single "not specified" group is not worth a heading of its own.
 */
async function ExamList({ documents, term }: { documents: DocumentSummary[]; term: number | null }) {
  const { t } = await getI18n();
  const groups = groupExamsByTerm(documents);
  const onlyUnspecified = groups.length === 1 && groups[0].term === null;

  if (term !== null || onlyUnspecified) {
    // One flat list, still in the usual type order (contrôle, synthèse, national, corrigé).
    return (
      <>
        <SectionHeader overline={term !== null ? t.exams.terms[term] : t.categories.exams.section} id="documents" />
        <DocumentList documents={groups.flatMap((group) => group.documents)} labelledBy="documents" />
      </>
    );
  }
  return (
    <>
      {groups.map((group) => {
        const id = `term-${group.term ?? "none"}`;
        return (
          <section key={id} aria-labelledby={id} className="flex flex-col gap-3">
            <h2 id={id} className="eyebrow">
              {group.term !== null ? t.exams.terms[group.term] : t.exams.termUnknown}
            </h2>
            <DocumentList documents={group.documents} labelledBy={id} />
          </section>
        );
      })}
    </>
  );
}
