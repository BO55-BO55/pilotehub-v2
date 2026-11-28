import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { AccountPage, FormSkeleton, gradeOptions, sectionOptions } from "@/components/account/account-ui";
import { GradeStepForm, SectionStepForm } from "@/components/account/forms";
import { LoadFailed } from "@/components/catalogue/load-failed";
import { getI18n } from "@/i18n";
import { chooseGrade, chooseSection } from "@/lib/accounts/actions";
import { accountsEnabled } from "@/lib/accounts/gate";
import { onboardingState, safeLocalNext } from "@/lib/accounts/school";
import { getStudent } from "@/lib/accounts/student";
import { getSchoolOptions } from "@/lib/catalogue/queries";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t.account.onboardingTitle, robots: { index: false } };
}

/**
 * First-login onboarding, and changing the choice later (same page): 1. the grade, from the real
 * taxonomy; 2. only for a grade that has sections (`grade_sections`), one of THAT grade's sections.
 * The choice is saved on the student's own profile and the catalogue then opens on it.
 */
export default async function OnboardingPage({ searchParams }: PageProps<"/[locale]/onboarding">) {
  if (!accountsEnabled()) notFound();
  const { t } = await getI18n();
  return (
    <AccountPage title={t.account.onboardingTitle} lead={t.account.onboardingLead} backHref="/account">
      <Suspense fallback={<FormSkeleton />}>
        <OnboardingContent searchParams={searchParams} />
      </Suspense>
    </AccountPage>
  );
}

async function OnboardingContent({ searchParams }: { searchParams: PageProps<"/[locale]/onboarding">["searchParams"] }) {
  const { locale, t, path } = await getI18n();
  const params = await searchParams;
  const next = safeLocalNext(locale, params.next);
  const student = await getStudent();
  if (!student) redirect(`${path("/sign-in")}?${new URLSearchParams({ next: path("/onboarding") })}`);
  const options = await getSchoolOptions(locale);
  if (!options.ok) return <LoadFailed failure={options} />;
  const place = { student, grades: options.data, state: onboardingState(student.choice, options.data) };
  if (student.status !== "active") {
    return <p role="status" className="text-body text-ink-600">{t.account.suspended}</p>;
  }

  const current = place.state.status === "needs_grade" ? null : place.state.grade;
  const requested = typeof params.grade === "string" ? place.grades.find((grade) => grade.slug === params.grade) : undefined;

  // Step 2: the sections of the grade chosen in step 1 (only grades that have sections get here).
  if (requested && requested.sections.length > 0) {
    const currentSection = place.state.status === "complete" && place.state.grade.id === requested.id ? place.state.section : null;
    return (
      <SectionStepForm
        action={chooseSection.bind(null, locale)}
        t={t.account}
        grade={requested.slug}
        gradeName={requested.name}
        sections={sectionOptions(requested, t.account)}
        selected={currentSection?.code ?? null}
        next={next}
        otherGradeHref={path(`/onboarding${next ? `?${new URLSearchParams({ next })}` : ""}`)}
      />
    );
  }

  // Step 1: the grade.
  return (
    <GradeStepForm
      action={chooseGrade.bind(null, locale)}
      t={t.account}
      grades={gradeOptions(place.grades, t.account)}
      selected={requested?.slug ?? current?.slug ?? null}
      next={next}
    />
  );
}
