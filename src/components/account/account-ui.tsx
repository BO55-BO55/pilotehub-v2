import { CircleUserRound } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { ListCard, ListRowLink } from "@/components/features/list-rows";
import { PageHeading } from "@/components/layout/page-heading";
import { PageShell } from "@/components/layout/page-shell";
import { TopBarPage } from "@/components/layout/top-bar";
import { SectionHeader, Skeleton } from "@/components/ui/surfaces";
import { getI18n } from "@/i18n";
import { accountsEnabled } from "@/lib/accounts/gate";
import type { OnboardingState, SchoolGrade } from "@/lib/accounts/school";
import { studentHomePath } from "@/lib/accounts/school";
import { getStudentPlace } from "@/lib/accounts/student";
import { fill } from "@/lib/accounts/form-state";
import type { ChoiceOption } from "./forms";

/** The frame of every account page: top bar (phones), heading (desktop), narrow column, public note. */
export async function AccountPage({
  title,
  lead,
  backHref = "/",
  children,
}: {
  title: string;
  lead?: string;
  backHref?: string;
  children: ReactNode;
}) {
  const { t } = await getI18n();
  return (
    <>
      <TopBarPage title={title} backHref={backHref} />
      <PageShell width="narrow" bottomSpace="none" className="flex flex-col gap-6 lg:gap-8">
        <PageHeading title={title} lead={lead} />
        {lead ? <p className="text-body text-ink-600 lg:hidden">{lead}</p> : null}
        <div className="flex max-w-xl flex-col gap-6">{children}</div>
        <p className="max-w-xl text-caption text-ink-600">{t.account.publicNote}</p>
      </PageShell>
    </>
  );
}

export function FormSkeleton() {
  return (
    <div className="flex flex-col gap-5" aria-hidden>
      <Skeleton className="h-control" />
      <Skeleton className="h-control" />
      <Skeleton className="h-control" />
    </div>
  );
}

/** "Bac · Sciences techniques", or just the grade in a grade without sections. */
export function choiceLabel(state: Extract<OnboardingState, { status: "complete" }>): string {
  return state.section ? `${state.grade.name} · ${state.section.name}` : state.grade.name;
}

/** Radio options for the grade step: the grade, and how many sections or subjects it has. */
export function gradeOptions(grades: SchoolGrade[], t: { sections: string; subjects: string; subjectsSoon: string }): ChoiceOption[] {
  return grades.map((grade) => ({
    value: grade.slug,
    label: grade.name,
    detail:
      grade.sections.length > 0
        ? `${grade.levelName} · ${fill(t.sections, { count: grade.sections.length })}`
        : `${grade.levelName} · ${grade.subjectCount > 0 ? fill(t.subjects, { count: grade.subjectCount }) : t.subjectsSoon}`,
  }));
}

export function sectionOptions(grade: SchoolGrade, t: { subjects: string; subjectsSoon: string }): ChoiceOption[] {
  return grade.sections.map((section) => ({
    value: section.code,
    label: section.name,
    detail: section.subjectCount > 0 ? fill(t.subjects, { count: section.subjectCount }) : t.subjectsSoon,
  }));
}

/**
 * Personalised start: a signed-in student's grade and section at the top of Accueil and Explorer,
 * or an invitation to choose them. Renders nothing for visitors, and nothing at all (no dynamic
 * work) when accounts are off. Render inside <Suspense>: it reads the session cookie.
 */
export async function StudentShortcut({ className }: { className?: string }) {
  if (!accountsEnabled()) return null;
  const { locale, t, path } = await getI18n();
  const place = await getStudentPlace(locale);
  if (!place) return null;
  const { state } = place;
  return (
    <section aria-labelledby="student-shortcut" className={className}>
      <SectionHeader overline={t.account.shortcutLabel} id="student-shortcut" />
      <ListCard className="mt-3">
        {state.status === "complete" ? (
          <ListRowLink href={path(studentHomePath(state))} asset="book-open-22" tile title={choiceLabel(state)} subtitle={t.account.shortcutOpen} />
        ) : (
          <ListRowLink href={path("/onboarding")} icon={CircleUserRound} tile title={t.account.onboardingTitle} subtitle={t.account.shortcutChoose} />
        )}
      </ListCard>
    </section>
  );
}

export function TextLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link href={href} className="font-semibold text-blue-600 underline-offset-4 hover:underline focus-visible:underline">
      {children}
    </Link>
  );
}
