import type { Course, CurriculumEntry, DocumentSummary, Section, SubjectSummary } from "./types";

/**
 * School sections (tracks) in the catalogue. Pure functions, no I/O: tests/unit/sections.test.ts.
 *
 * The model, as the database already has it:
 *  - `sections` is the taxonomy (Mathématiques, Sciences expérimentales, …).
 *  - A `curriculum` row is a subject taught in a grade, for ONE section (`section_id` set) or for
 *    ALL sections of the grade (`section_id` null).
 *  - A grade "has sections" when the taxonomy says so (`grade_sections`: 2ème, 3ème and Bac have
 *    tracks) or one of its curriculum rows names a section. Only then does a student have to choose
 *    one; other grades never show a choice. That never depends on how many subjects a section has:
 *    a section whose subjects are not listed yet shows "coming soon", it does not make the grade
 *    fall back to an unsectioned catalogue.
 *  - A document carries `section_id` the same way: set for one section's material, null for
 *    material shared by every section.
 *
 * What a student sees once a section S is chosen:
 *  - subjects: the rows for S plus the shared rows (never another section's);
 *  - documents of a subject: the documents tagged S, plus untagged ones ONLY when the subject has a
 *    shared curriculum row (that is what makes them shared). A document tagged for another
 *    section never appears, however well grade and subject match.
 *
 * The choice lives in the URL as `?section=<code>` on every page it scopes (grade, course,
 * exams with their trimester filters), so refresh, links and Back/Forward all keep it.
 */

export const SECTION_PARAM = "section";

const SECTION_CODE = /^[a-z0-9_]{1,40}$/;

type SearchParams = Record<string, string | string[] | undefined>;

/** The section code a URL names, or null when it names none or something malformed. */
export function parseSectionParam(search: SearchParams = {}): string | null {
  const raw = search[SECTION_PARAM];
  const value = Array.isArray(raw) ? raw[0] : raw;
  return typeof value === "string" && SECTION_CODE.test(value) ? value : null;
}

/** `href` with `?section=<code>` first in its query (kept when null: nothing is added). */
export function withSection(href: string, sectionCode: string | null | undefined): string {
  if (!sectionCode) return href;
  const [path, query = ""] = href.split("?");
  const others = new URLSearchParams(query);
  others.delete(SECTION_PARAM);
  const params = new URLSearchParams({ [SECTION_PARAM]: sectionCode });
  for (const [key, value] of others) params.append(key, value);
  return `${path}?${params.toString()}`;
}

/** A grade's page, optionally with a section already chosen (without a language prefix). */
export function gradeHref(gradeSlug: string, sectionCode?: string | null): string {
  return withSection(`/explorer/${gradeSlug}`, sectionCode);
}

export type SectionChoice =
  /** The grade has no sections: there is nothing to choose. */
  | { kind: "none" }
  /** The grade has sections and the URL names none of them (`unknown`: it named one that does not exist here). */
  | { kind: "choose"; unknown: boolean }
  | { kind: "selected"; section: Section };

export function resolveSection(sections: Section[], code: string | null): SectionChoice {
  if (sections.length === 0) return { kind: "none" };
  if (code === null) return { kind: "choose", unknown: false };
  const section = sections.find((candidate) => candidate.code === code);
  return section ? { kind: "selected", section } : { kind: "choose", unknown: true };
}

/**
 * The subjects of a grade for a section, in curriculum order. A grade without sections lists all its
 * subjects. For a grade with sections, a subject appears once: through the section's own row when it
 * has one, otherwise through the shared row. No section chosen (or an unknown one) lists nothing.
 */
export function subjectsForSection(entries: CurriculumEntry[], sections: Section[], sectionCode: string | null): SubjectSummary[] {
  const choice = resolveSection(sections, sectionCode);
  if (choice.kind === "choose") return [];
  const wanted = choice.kind === "selected" ? choice.section.code : null;
  const inScope = entries
    .map((entry, index) => ({ entry, index }))
    .filter(({ entry }) => (choice.kind === "none" ? true : entry.sectionCode === wanted || entry.sectionCode === null))
    .sort((a, b) => a.entry.sortOrder - b.entry.sortOrder || a.index - b.index);
  const seen = new Set<string>();
  const subjects: SubjectSummary[] = [];
  for (const { entry } of inScope) {
    if (seen.has(entry.subject.slug)) continue;
    seen.add(entry.subject.slug);
    subjects.push(entry.subject);
  }
  return subjects;
}

/** Which documents of a course a student may see (see `documentsForScope`). */
export type DocumentScope = {
  gradeHasSections: boolean;
  sectionCode: string | null;
  /** The subject has a curriculum row shared by all sections, so untagged documents are shared too. */
  sharedCourse: boolean;
};

export type CourseScope =
  | { status: "found"; section: Section | null; description: string | null; scope: DocumentScope }
  /** The grade has sections and the URL names none (or an unknown one): ask the student to choose. */
  | { status: "choose_section" }
  /** The chosen section does not list this subject. */
  | { status: "not_found" };

/** Resolves a course for the section in the URL. */
export function resolveCourse(course: Pick<Course, "sections" | "variants">, sectionCode: string | null): CourseScope {
  const firstDescription = (rows: Array<{ description: string | null }>) => rows.find((row) => row.description)?.description ?? null;

  if (course.sections.length === 0) {
    if (course.variants.length === 0) return { status: "not_found" };
    return {
      status: "found",
      section: null,
      description: firstDescription(course.variants),
      scope: { gradeHasSections: false, sectionCode: null, sharedCourse: false },
    };
  }

  const choice = resolveSection(course.sections, sectionCode);
  if (choice.kind !== "selected") return { status: "choose_section" };
  const own = course.variants.find((variant) => variant.sectionCode === choice.section.code);
  const shared = course.variants.find((variant) => variant.sectionCode === null);
  if (!own && !shared) return { status: "not_found" };
  return {
    status: "found",
    section: choice.section,
    description: own?.description ?? shared?.description ?? null,
    scope: { gradeHasSections: true, sectionCode: choice.section.code, sharedCourse: Boolean(shared) },
  };
}

/**
 * The documents of a course visible in a scope. Without sections everything is shown (nothing to
 * mix). With sections: the chosen section's documents, plus untagged ones only for a shared course.
 * Documents tagged for another section are never shown.
 */
export function documentsForScope(documents: DocumentSummary[], scope: DocumentScope): DocumentSummary[] {
  if (!scope.gradeHasSections) return documents;
  return documents.filter((doc) => doc.sectionCode === scope.sectionCode || (doc.sectionCode === null && scope.sharedCourse));
}

/** A document reduced to what counting needs. */
export type DocumentRef = { subjectSlug: string; sectionCode: string | null };

/**
 * How many documents each subject has for the chosen section, by the same visibility rule as
 * `documentsForScope` (a document tagged for another section is never counted; an untagged one
 * counts only for a subject that has a shared curriculum row). Grades without sections count all.
 */
export function documentCountsBySubject(
  documents: DocumentRef[],
  entries: CurriculumEntry[],
  sections: Section[],
  sectionCode: string | null,
): Map<string, number> {
  const sectioned = sections.length > 0;
  const sharedSubjects = new Set(entries.filter((entry) => entry.sectionCode === null).map((entry) => entry.subject.slug));
  const counts = new Map<string, number>();
  for (const doc of documents) {
    const visible = !sectioned || doc.sectionCode === sectionCode || (doc.sectionCode === null && sharedSubjects.has(doc.subjectSlug));
    if (visible) counts.set(doc.subjectSlug, (counts.get(doc.subjectSlug) ?? 0) + 1);
  }
  return counts;
}
