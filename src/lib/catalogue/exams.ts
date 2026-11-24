import { parseSectionParam, SECTION_PARAM } from "./sections";
import { isCategoryCode, isTerm, TERMS, type CategoryCode, type DocumentSummary, type Term } from "./types";

/**
 * How a course page is selected and filtered. Everything that decides what a student sees —
 * the section, the tab (courses / exercises / exams), the trimester and the exam type — lives in
 * the URL and nowhere else, so a link, a refresh and the back button always agree with the screen.
 *
 *   /explorer/{grade}/{subject}                      Courses tab (the default; no segment)
 *   /explorer/{grade}/{subject}/exercises            Exercises tab
 *   /explorer/{grade}/{subject}/exams                Exams tab
 *   /explorer/{grade}/{subject}/exams?term=2&type=devoir_controle
 *   /explorer/{grade}/{subject}/exams?section=maths&term=2    in a grade with sections (sections.ts)
 *
 * Pure functions, no I/O: see tests/unit/course-selection.test.ts.
 */

/** Exam types the filter always offers, because students look for these first. */
export const CORE_EXAM_TYPES = ["devoir_controle", "devoir_synthese"] as const;

/** Display order of the exam types (matches `document_types.sort_order`). */
const EXAM_TYPE_ORDER = ["devoir_controle", "devoir_synthese", "national_exam", "correction"];

export type CourseSelection = {
  /** `sections.code` from `?section=`; null when the URL names none (grades without sections). */
  section: string | null;
  category: CategoryCode;
  /** Only meaningful for exams; always null otherwise. */
  term: Term | null;
  /** A document type code; only meaningful for exams; always null otherwise. */
  type: string | null;
};

type SearchParams = Record<string, string | string[] | undefined>;

function first(value: string | string[] | undefined): string {
  return (Array.isArray(value) ? value[0] : value) ?? "";
}

/**
 * Reads the selection from the optional catch-all segments and the query string.
 * Returns null when the URL names no page (unknown tab, extra segments): the caller shows a 404.
 * Unknown or malformed filter values are ignored (treated as "all"), never an error, so an old
 * or hand-edited link still opens the page.
 */
export function parseCourseSelection(segments: string[] | undefined, search: SearchParams = {}): CourseSelection | null {
  let category: CategoryCode;
  if (!segments || segments.length === 0) category = "courses";
  else if (segments.length === 1 && isCategoryCode(segments[0])) category = segments[0];
  else return null;

  const section = parseSectionParam(search);
  if (category !== "exams") return { section, category, term: null, type: null };

  const termValue = Number(first(search.term));
  const typeValue = first(search.type);
  return {
    section,
    category,
    term: isTerm(termValue) ? termValue : null,
    type: /^[a-z0-9_]{1,40}$/.test(typeValue) ? typeValue : null,
  };
}

/**
 * The canonical path (and query) of a selection, without the language prefix. The inverse of
 * parseCourseSelection: parse(href(selection)) returns the same selection.
 */
export function courseHref(
  gradeSlug: string,
  subjectSlug: string,
  selection: { category: CategoryCode; section?: string | null; term?: Term | null; type?: string | null },
): string {
  const base = `/explorer/${gradeSlug}/${subjectSlug}`;
  const path = selection.category === "courses" ? base : `${base}/${selection.category}`;
  // The section comes first, then the exam filters: one canonical spelling per selection.
  const query = new URLSearchParams();
  if (selection.section) query.set(SECTION_PARAM, selection.section);
  if (selection.category === "exams") {
    if (selection.term) query.set("term", String(selection.term));
    if (selection.type) query.set("type", selection.type);
  }
  const text = query.toString();
  return text ? `${path}?${text}` : path;
}

/** Stable identity of a selection, for keys and comparisons ("exams|2|devoir_controle"). */
export function selectionKey(selection: CourseSelection): string {
  return `${selection.section ?? ""}|${selection.category}|${selection.term ?? ""}|${selection.type ?? ""}`;
}

/** The documents a selection shows, in the order given. */
export function selectDocuments(documents: DocumentSummary[], selection: CourseSelection): DocumentSummary[] {
  return documents.filter((doc) => {
    if (doc.categoryCode !== selection.category) return false;
    if (selection.category !== "exams") return true;
    if (selection.term !== null && doc.term !== selection.term) return false;
    if (selection.type !== null && doc.typeCode !== selection.type) return false;
    return true;
  });
}

function typeRank(code: string): number {
  const index = EXAM_TYPE_ORDER.indexOf(code);
  return index === -1 ? EXAM_TYPE_ORDER.length : index;
}

export type ExamGroup = { term: Term | null; documents: DocumentSummary[] };

/**
 * Exams grouped by trimester (1, 2, 3, then those without one). Inside a group, exam types keep
 * their usual order (contrôle, synthèse, national, corrigé) and otherwise the incoming order.
 */
export function groupExamsByTerm(documents: DocumentSummary[]): ExamGroup[] {
  const groups: ExamGroup[] = [];
  for (const term of [...TERMS, null] as const) {
    const inGroup = documents
      .map((doc, index) => ({ doc, index }))
      .filter(({ doc }) => (term === null ? !isTerm(doc.term) : doc.term === term))
      .sort((a, b) => typeRank(a.doc.typeCode) - typeRank(b.doc.typeCode) || a.index - b.index)
      .map(({ doc }) => doc);
    if (inGroup.length > 0) groups.push({ term, documents: inGroup });
  }
  return groups;
}

/** Exam types to offer as filters: the two core ones, plus any other type present in the data. */
export function examTypeOptions(documents: DocumentSummary[]): string[] {
  const present = new Set(documents.filter((d) => d.categoryCode === "exams").map((d) => d.typeCode));
  const options = new Set<string>(CORE_EXAM_TYPES);
  for (const code of present) options.add(code);
  return [...options].sort((a, b) => typeRank(a) - typeRank(b) || a.localeCompare(b));
}
