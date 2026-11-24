/**
 * Shapes the website reads from the catalogue. They are plain serialisable objects so the
 * loaders can be cached with "use cache" and passed to Client Components. Every name in them is
 * already in the language the loader was called for.
 */

export const CATEGORY_CODES = ["courses", "exercises", "exams"] as const;
export type CategoryCode = (typeof CATEGORY_CODES)[number];

export function isCategoryCode(value: unknown): value is CategoryCode {
  return typeof value === "string" && (CATEGORY_CODES as readonly string[]).includes(value);
}

/** Trimesters, as stored in `documents.term` (1, 2 or 3). */
export const TERMS = [1, 2, 3] as const;
export type Term = (typeof TERMS)[number];

export function isTerm(value: unknown): value is Term {
  return value === 1 || value === 2 || value === 3;
}

/**
 * Result of a catalogue read. Failures are values, not exceptions, so a page can show the
 * right state (and so a failed read is cached for seconds, never as content).
 */
export type LoadResult<T> =
  | { ok: true; data: T }
  | { ok: false; reason: "not_configured" | "unavailable" };

export type LoadFailure = Extract<LoadResult<unknown>, { ok: false }>;

/** A school level (Figma "Middle School" / "High School"): a cycle and its grades. */
export type Level = {
  code: string;
  name: string;
  grades: GradeSummary[];
};

export type GradeSummary = {
  slug: string;
  /** Stable grade code ("7b" … "4s"). */
  code: string;
  name: string;
  subjectCount: number;
};

export type Grade = {
  id: number;
  slug: string;
  code: string;
  name: string;
  level: { code: string; name: string };
};

export type SubjectSummary = {
  slug: string;
  name: string;
};

/** A course: one subject taught in one grade (a `curriculum` row). */
export type Course = {
  grade: Grade;
  subject: SubjectSummary & { id: number };
  description: string | null;
};

export type DocumentSummary = {
  id: string;
  title: string;
  gradeName: string;
  subjectName: string;
  /** Usually one of CATEGORY_CODES; administrators may add categories later. */
  categoryCode: string;
  /** Document type code ("devoir_controle", "devoir_synthese", "course"…). */
  typeCode: string;
  /** Document type name in the requested language ("Devoir de contrôle"). */
  typeName: string;
  /** Trimester (1–3), or null when the document has none (courses, national exams, untagged). */
  term: number | null;
  fileType: string | null;
};

export type DocumentAccess = "full" | "preview" | "locked" | "none";

export type DocumentDetail = DocumentSummary & {
  description: string | null;
  grade: { slug: string; name: string };
  level: { code: string; name: string };
  subject: SubjectSummary;
  fileSizeBytes: number | null;
  pageCount: number | null;
  schoolYear: number | null;
  publishedAt: string | null;
  access: DocumentAccess;
};

export type FaqItem = {
  id: string;
  question: string;
  answer: string;
};
