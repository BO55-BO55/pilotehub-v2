import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { GradeRow, SubjectTile } from "@/components/catalogue/cards";
import { LoadFailed } from "@/components/catalogue/load-failed";
import { SectionContext } from "@/components/catalogue/section-context";
import { PageSkeleton } from "@/components/catalogue/skeletons";
import { Breadcrumbs } from "@/components/layout/breadcrumbs";
import { PageHeading } from "@/components/layout/page-heading";
import { PageShell } from "@/components/layout/page-shell";
import { TopBarPage } from "@/components/layout/top-bar";
import { EmptyState, SectionHeader } from "@/components/ui/surfaces";
import { getI18n } from "@/i18n";
import { courseHref } from "@/lib/catalogue/exams";
import { getGradeCurriculum, getGradeDocumentRefs } from "@/lib/catalogue/queries";
import {
  documentCountsBySubject,
  gradeHref,
  parseSectionParam,
  resolveSection,
  subjectsForSection,
} from "@/lib/catalogue/sections";

type Props = PageProps<"/[locale]/explorer/[grade]">;

export async function generateMetadata({ params, searchParams }: Props): Promise<Metadata> {
  const { locale, t } = await getI18n();
  const { grade } = await params;
  const search = await searchParams;
  const result = await getGradeCurriculum(locale, grade);
  if (!result.ok || !result.data) return { title: t.explorer.title };
  const choice = resolveSection(result.data.sections, parseSectionParam(search));
  const section = choice.kind === "selected" ? ` · ${choice.section.name}` : "";
  return { title: `${result.data.grade.name}${section}` };
}

/**
 * A grade (Figma "Mobile / 03 Subjects", node 27:545). In a grade whose curriculum has sections the
 * student first chooses one (`?section=` in the URL, so refresh, links and Back/Forward keep it) and
 * then sees only that section's subjects; a grade without sections goes straight to its subjects.
 */
export default function GradePage({ params, searchParams }: Props) {
  return (
    <Suspense fallback={<PageSkeleton rows={6} />}>
      <GradeContent params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function GradeContent({ params, searchParams }: Pick<Props, "params" | "searchParams">) {
  const { grade: gradeSlug } = await params;
  const search = await searchParams;
  const { locale, t, path } = await getI18n();
  const result = await getGradeCurriculum(locale, gradeSlug);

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

  const { grade, sections, entries } = result.data;
  const levelHref = `/explorer?level=${encodeURIComponent(grade.level.code)}`;
  const choice = resolveSection(sections, parseSectionParam(search));

  // Step 2 of 3: choose the section.
  if (choice.kind === "choose") {
    return (
      <>
        <TopBarPage title={grade.name} backHref={levelHref} />
        <PageShell className="flex flex-col gap-4 lg:gap-6">
          <Breadcrumbs items={[{ label: grade.level.name, href: levelHref }, { label: grade.name }]} />
          <PageHeading overline={grade.level.name} title={grade.name} lead={t.grade.chooseSectionLead} />
          {/* The page heading is desktop-only (phones have the top bar): say it here on phones. */}
          <p className="text-body-s text-ink-600 lg:hidden">{t.grade.chooseSectionLead}</p>
          {choice.unknown ? (
            <p role="status" className="text-body-s text-ink-600">
              {t.grade.sectionUnknown}
            </p>
          ) : null}
          <section aria-labelledby="sections" className="flex flex-col gap-3">
            <h2 id="sections" className="eyebrow">
              {t.grade.chooseSection}
            </h2>
            <ul aria-label={t.grade.sectionList} className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
              {sections.map((section) => {
                const count = subjectsForSection(entries, sections, section.code).length;
                return (
                  <li key={section.code}>
                    <GradeRow
                      href={path(gradeHref(grade.slug, section.code))}
                      title={section.name}
                      subtitle={count > 0 ? t.explorer.subjects(count) : t.grade.sectionSoon}
                    />
                  </li>
                );
              })}
            </ul>
          </section>
        </PageShell>
      </>
    );
  }

  // Step 3 (or step 2 for a grade without sections): the subjects.
  const section = choice.kind === "selected" ? choice.section : null;
  const sectionCode = section?.code ?? null;
  const subjects = subjectsForSection(entries, sections, sectionCode);
  const refs = await getGradeDocumentRefs(grade.id);
  const counts = refs.ok ? documentCountsBySubject(refs.data, entries, sections, sectionCode) : new Map<string, number>();
  const crumbs = [
    { label: grade.level.name, href: levelHref },
    ...(section ? [{ label: grade.name, href: gradeHref(grade.slug) }, { label: section.name }] : [{ label: grade.name }]),
  ];

  return (
    <>
      <TopBarPage title={section ? section.name : grade.name} backHref={section ? gradeHref(grade.slug) : levelHref} />
      <PageShell className="flex flex-col gap-4 lg:gap-6">
        <Breadcrumbs items={crumbs} />
        <PageHeading overline={grade.level.name} title={grade.name} />
        {section ? <SectionContext name={section.name} changeHref={gradeHref(grade.slug)} /> : null}

        <section aria-labelledby="subjects" className="flex flex-col gap-4">
          <SectionHeader overline={section?.name ?? grade.name} title={t.grade.selectSubject} id="subjects" className="lg:hidden" />
          <h2 id="subjects-desktop" className="eyebrow hidden lg:block">
            {t.grade.selectSubject}
          </h2>
          {subjects.length === 0 ? (
            <EmptyState
              asset="book-open-36"
              title={t.grade.noSubjectsTitle}
              body={section ? t.grade.noSectionSubjectsBody : t.grade.noSubjectsBody}
            />
          ) : (
            <ul className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-4">
              {subjects.map((subject) => {
                const count = counts.get(subject.slug) ?? 0;
                return (
                  <li key={subject.slug}>
                    <SubjectTile
                      href={path(courseHref(grade.slug, subject.slug, { category: "courses", section: sectionCode }))}
                      slug={subject.slug}
                      name={subject.name}
                      meta={count > 0 ? t.grade.documents(count) : undefined}
                    />
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </PageShell>
    </>
  );
}
