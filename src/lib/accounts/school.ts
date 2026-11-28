import type { EnabledLocale } from "@/i18n/config";
import { gradeHref } from "@/lib/catalogue/sections";

/**
 * A student's school choice: their grade, and their section in a grade that has sections.
 * Pure rules shared by onboarding, the account page and the personalised catalogue; the database
 * enforces the same pairing (migration 20261128000100: a section must belong to the grade).
 */

/** A section the taxonomy gives a grade (`grade_sections`), with how many subjects it lists. */
export type SchoolSection = { id: number; code: string; name: string; subjectCount: number };

/** A grade a student can choose. `sections` is empty for a grade without sections. */
export type SchoolGrade = {
  id: number;
  slug: string;
  code: string;
  name: string;
  levelName: string;
  /** Subjects listed for the whole grade (grades without sections). */
  subjectCount: number;
  sections: SchoolSection[];
};

/** What a profile stores. */
export type SchoolChoice = { gradeId: number | null; sectionId: number | null };

export type OnboardingState =
  | { status: "needs_grade" }
  | { status: "needs_section"; grade: SchoolGrade }
  | { status: "complete"; grade: SchoolGrade; section: SchoolSection | null };

/**
 * Where a student stands. A stored pair that the taxonomy no longer supports (a grade removed, or a
 * section no longer offered) asks again instead of guessing.
 */
export function onboardingState(choice: SchoolChoice | null, grades: SchoolGrade[]): OnboardingState {
  const grade = choice?.gradeId == null ? undefined : grades.find((candidate) => candidate.id === choice.gradeId);
  if (!grade) return { status: "needs_grade" };
  if (grade.sections.length === 0) return { status: "complete", grade, section: null };
  const section = grade.sections.find((candidate) => candidate.id === choice?.sectionId);
  return section ? { status: "complete", grade, section } : { status: "needs_section", grade };
}

export type ChoiceError = "grade_required" | "unknown_grade" | "section_required" | "unknown_section" | "no_sections";

export type ChoiceCheck =
  | { ok: true; grade: SchoolGrade; section: SchoolSection | null }
  | { ok: false; error: ChoiceError; grade?: SchoolGrade };

/**
 * Validates a submitted choice against the real taxonomy: the grade must exist; a grade with
 * sections needs one of ITS sections; a grade without sections takes none.
 */
export function validateSchoolChoice(
  grades: SchoolGrade[],
  gradeSlug: string | null | undefined,
  sectionCode: string | null | undefined,
): ChoiceCheck {
  const slug = gradeSlug?.trim() ?? "";
  const code = sectionCode?.trim() ?? "";
  if (!slug) return { ok: false, error: "grade_required" };
  const grade = grades.find((candidate) => candidate.slug === slug);
  if (!grade) return { ok: false, error: "unknown_grade" };
  if (grade.sections.length === 0) {
    return code ? { ok: false, error: "no_sections", grade } : { ok: true, grade, section: null };
  }
  if (!code) return { ok: false, error: "section_required", grade };
  const section = grade.sections.find((candidate) => candidate.code === code);
  return section ? { ok: true, grade, section } : { ok: false, error: "unknown_section", grade };
}

/** The student's starting point in the catalogue (without the locale): their grade, in their section. */
export function studentHomePath(state: Extract<OnboardingState, { status: "complete" }>): string {
  return gradeHref(state.grade.slug, state.section?.code ?? null);
}

/**
 * A post-sign-in destination: only a path of this site in the same language ("/fr/…"), never another
 * origin ("//evil.example", "/\\evil"), never an account page that would loop. Null otherwise.
 */
export function safeLocalNext(locale: EnabledLocale, value: unknown): string | null {
  if (typeof value !== "string" || value.length > 512) return null;
  if (value !== `/${locale}` && !value.startsWith(`/${locale}/`) && !value.startsWith(`/${locale}?`)) return null;
  if (value.includes("//") || value.includes("\\") || /[\u0000-\u001f]/.test(value)) return null;
  const rest = value.slice(locale.length + 1);
  if (/^\/(sign-in|sign-up|forgot-password|auth\/)/.test(rest)) return null;
  return value;
}
