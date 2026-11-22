import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { CategoryTabs } from "@/components/catalogue/category-tabs";
import { DocumentList } from "@/components/catalogue/document-list";
import { LoadFailed } from "@/components/catalogue/load-failed";
import { PageSkeleton } from "@/components/catalogue/skeletons";
import { Breadcrumbs } from "@/components/layout/breadcrumbs";
import { PageHeading } from "@/components/layout/page-heading";
import { PageShell } from "@/components/layout/page-shell";
import { TopBarPage } from "@/components/layout/top-bar";
import { ButtonLink } from "@/components/ui/button";
import { EmptyState, SectionHeader } from "@/components/ui/surfaces";
import { getDictionary } from "@/i18n";
import { getCourse, getCourseDocuments } from "@/lib/catalogue/queries";
import { isCategoryCode, type CategoryCode } from "@/lib/catalogue/types";

type Props = PageProps<"/explorer/[grade]/[subject]/[[...category]]">;

/** `/explorer/{grade}/{subject}` is the Courses tab; `/exercises` and `/exams` the others. */
function categoryFrom(segments: string[] | undefined): CategoryCode | null {
  if (!segments || segments.length === 0) return "courses";
  if (segments.length === 1 && isCategoryCode(segments[0])) return segments[0];
  return null;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { grade, subject, category } = await params;
  const result = await getCourse(grade, subject);
  const code = categoryFrom(category);
  if (!result.ok || !result.data || !code) return { title: "Explorer" };
  const t = getDictionary();
  const { grade: g, subject: s, description } = result.data;
  return {
    title: `${s.name} · ${g.name} — ${t.categories[code].label}`,
    description: description ?? undefined,
  };
}

/** A course: one subject in one grade, its documents grouped by category (Figma node 27:662). */
export default function CoursePage({ params }: Props) {
  return (
    <Suspense fallback={<PageSkeleton rows={4} />}>
      <CourseContent params={params} />
    </Suspense>
  );
}

async function CourseContent({ params }: Pick<Props, "params">) {
  const t = getDictionary();
  const { grade: gradeSlug, subject: subjectSlug, category } = await params;
  const code = categoryFrom(category);
  if (!code) notFound();

  const course = await getCourse(gradeSlug, subjectSlug);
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
  const documents = await getCourseDocuments(grade.id, subject.id);
  const gradeHref = `/explorer/${grade.slug}`;
  const levelHref = `/explorer?level=${encodeURIComponent(grade.level.code)}`;
  const inCategory = documents.ok ? documents.data.filter((doc) => doc.categoryCode === code) : [];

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

        <CategoryTabs gradeSlug={grade.slug} subjectSlug={subject.slug} current={code} className="lg:max-w-lg" />

        <section aria-label={t.categories[code].label} className="flex flex-col gap-4">
          {!documents.ok ? (
            <LoadFailed failure={documents} />
          ) : inCategory.length === 0 ? (
            <EmptyState
              asset="book-open-36"
              title={t.course.emptyTitle}
              body={t.course.emptyBody}
              action={
                <ButtonLink href={gradeHref} variant="tonal">
                  {t.course.allSubjects}
                </ButtonLink>
              }
            />
          ) : (
            <>
              <SectionHeader overline={t.categories[code].section} id="documents" />
              <DocumentList documents={inCategory} labelledBy="documents" />
            </>
          )}
        </section>
      </PageShell>
    </>
  );
}
