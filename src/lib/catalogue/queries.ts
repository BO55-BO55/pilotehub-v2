import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { isSupabaseConfigured } from "@/lib/env";
import { createSupabasePublicClient } from "@/lib/supabase/public";
import type {
  Course,
  DocumentAccess,
  DocumentDetail,
  DocumentSummary,
  FaqItem,
  Grade,
  Level,
  LoadResult,
  SubjectSummary,
} from "./types";

/**
 * Catalogue data-access layer (read-only, public).
 *
 * Every loader runs as the `anon` role through the cookie-less public client, so it sees
 * exactly what Row Level Security grants visitors, and its result can be shared by all
 * visitors with "use cache".
 *
 * Freshness: content is managed directly in Supabase, so loaders use the `minutes` cache
 * profile (refreshed in the background at most a minute after a change). Failures are cached
 * for seconds only. All loaders carry the "catalogue" tag for on-demand revalidation.
 *
 * When accounts arrive, per-user data (bookmarks, access for signed-in users) should be read
 * with the server client in separate, uncached components; these loaders stay as they are.
 */

type PublicClient = ReturnType<typeof createSupabasePublicClient>;
type QueryResult<T> = { data: T | null; error: { message: string } | null };

export const CATALOGUE_TAG = "catalogue";

const SLUG_RE = /^[a-z0-9-]{1,80}$/;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isDocumentId(value: string): boolean {
  return UUID_RE.test(value);
}

function unwrap<T>(result: QueryResult<T>, label: string): T {
  if (result.error) throw new Error(`${label}: ${result.error.message}`);
  if (result.data === null) throw new Error(`${label}: no data`);
  return result.data;
}

function unwrapMaybe<T>(result: QueryResult<T>, label: string): T | null {
  if (result.error) throw new Error(`${label}: ${result.error.message}`);
  return result.data;
}

/** Embedded many-to-one rows can be typed as an object or a one-item array. */
function one<T>(value: T | T[] | null | undefined): T | null {
  if (Array.isArray(value)) return value[0] ?? null;
  return value ?? null;
}

const NOT_CONFIGURED = { ok: false, reason: "not_configured" } as const;

/**
 * Exported loaders check the configuration first and only then enter their cached part, so a
 * build without Supabase values renders the "not configured" state instead of a cache entry.
 */
function whenConfigured<T>(read: () => Promise<LoadResult<T>>): Promise<LoadResult<T>> {
  return isSupabaseConfigured() ? read() : Promise.resolve(NOT_CONFIGURED);
}

/** Runs a read inside the current "use cache" scope and gives the result its lifetime. */
async function load<T>(label: string, read: (db: PublicClient) => Promise<T>): Promise<LoadResult<T>> {
  try {
    const data = await read(createSupabasePublicClient());
    cacheLife("minutes");
    return { ok: true, data };
  } catch (error) {
    console.error(`[catalogue] ${label} failed:`, error instanceof Error ? error.message : error);
    cacheLife("seconds");
    return { ok: false, reason: "unavailable" };
  }
}

// Levels and grades -------------------------------------------------------------------------

/** School levels (cycles) with their grades and how many subjects each grade lists. */
export function getLevels(): Promise<LoadResult<Level[]>> {
  return whenConfigured(() => cachedLevels());
}

async function cachedLevels(): Promise<LoadResult<Level[]>> {
  "use cache";
  cacheTag(CATALOGUE_TAG);
  return load("levels", async (db) => {
    const [cycles, grades, curriculum] = await Promise.all([
      db.from("cycles").select("id, code, name_en").order("sort_order"),
      db.from("grades").select("id, cycle_id, slug, name_en").order("sort_order"),
      db.from("curriculum").select("grade_id, subject_id"),
    ]);
    const subjectsByGrade = new Map<number, Set<number>>();
    for (const row of unwrap(curriculum, "curriculum")) {
      const set = subjectsByGrade.get(row.grade_id) ?? new Set<number>();
      set.add(row.subject_id);
      subjectsByGrade.set(row.grade_id, set);
    }
    const gradeRows = unwrap(grades, "grades");
    return unwrap(cycles, "cycles").map((cycle) => ({
      code: cycle.code,
      name: cycle.name_en,
      grades: gradeRows
        .filter((grade) => grade.cycle_id === cycle.id)
        .map((grade) => ({
          slug: grade.slug,
          name: grade.name_en,
          subjectCount: subjectsByGrade.get(grade.id)?.size ?? 0,
        })),
    }));
  });
}

async function readGrade(db: PublicClient, slug: string): Promise<Grade | null> {
  // Awaited into a variable first: passed inline, maybeSingle()'s generic would be inferred
  // from unwrapMaybe's parameter type instead of the select string.
  const result = await db.from("grades").select("id, slug, name_en, cycle:cycles(code, name_en)").eq("slug", slug).maybeSingle();
  const row = unwrapMaybe(result, "grade");
  if (!row) return null;
  const cycle = one(row.cycle);
  return {
    id: row.id,
    slug: row.slug,
    name: row.name_en,
    level: { code: cycle?.code ?? "", name: cycle?.name_en ?? "" },
  };
}

/** A grade and the subjects (courses) it lists, in display order. Null when unknown. */
export function getGradeWithSubjects(gradeSlug: string): Promise<LoadResult<GradeWithSubjects | null>> {
  return whenConfigured(() => cachedGradeWithSubjects(gradeSlug));
}

type GradeWithSubjects = { grade: Grade; subjects: SubjectSummary[] };

async function cachedGradeWithSubjects(gradeSlug: string): Promise<LoadResult<GradeWithSubjects | null>> {
  "use cache";
  cacheTag(CATALOGUE_TAG);
  return load("grade", async (db) => {
    if (!SLUG_RE.test(gradeSlug)) return null;
    const grade = await readGrade(db, gradeSlug);
    if (!grade) return null;
    const rows = unwrap(
      await db
        .from("curriculum")
        .select("sort_order, subject:subjects(id, slug, name_en, sort_order)")
        .eq("grade_id", grade.id)
        .order("sort_order"),
      "curriculum",
    );
    const seen = new Set<number>();
    const subjects: SubjectSummary[] = [];
    for (const row of rows) {
      const subject = one(row.subject);
      if (!subject || seen.has(subject.id)) continue;
      seen.add(subject.id);
      subjects.push({ slug: subject.slug, name: subject.name_en });
    }
    return { grade, subjects };
  });
}

// Courses and documents --------------------------------------------------------------------

/** A course (subject taught in a grade). Null when the grade does not list that subject. */
export function getCourse(gradeSlug: string, subjectSlug: string): Promise<LoadResult<Course | null>> {
  return whenConfigured(() => cachedCourse(gradeSlug, subjectSlug));
}

async function cachedCourse(gradeSlug: string, subjectSlug: string): Promise<LoadResult<Course | null>> {
  "use cache";
  cacheTag(CATALOGUE_TAG);
  return load("course", async (db) => {
    if (!SLUG_RE.test(gradeSlug) || !SLUG_RE.test(subjectSlug)) return null;
    const [grade, subject] = await Promise.all([
      readGrade(db, gradeSlug),
      db.from("subjects").select("id, slug, name_en").eq("slug", subjectSlug).maybeSingle(),
    ]);
    const subjectRow = unwrapMaybe(subject, "subject");
    if (!grade || !subjectRow) return null;
    const rows = unwrap(
      await db
        .from("curriculum")
        .select("section_id, description")
        .eq("grade_id", grade.id)
        .eq("subject_id", subjectRow.id),
      "curriculum",
    );
    if (rows.length === 0) return null;
    // Prefer the description of the row that applies to every section.
    const description =
      rows.find((row) => row.section_id === null && row.description)?.description ??
      rows.find((row) => row.description)?.description ??
      null;
    return {
      grade,
      subject: { id: subjectRow.id, slug: subjectRow.slug, name: subjectRow.name_en },
      description,
    };
  });
}

/** Every published document of a course, in display order (all categories). */
export function getCourseDocuments(gradeId: number, subjectId: number): Promise<LoadResult<DocumentSummary[]>> {
  return whenConfigured(() => cachedCourseDocuments(gradeId, subjectId));
}

async function cachedCourseDocuments(gradeId: number, subjectId: number): Promise<LoadResult<DocumentSummary[]>> {
  "use cache";
  cacheTag(CATALOGUE_TAG);
  return load("course documents", async (db) => {
    const rows = unwrap(
      await db
        .from("documents")
        .select(
          "id, title, file_type, grade:grades(name_en), subject:subjects(name_en), category:categories(code), document_type:document_types(name_en)",
        )
        .eq("grade_id", gradeId)
        .eq("subject_id", subjectId)
        .order("sort_order", { ascending: true })
        .order("published_at", { ascending: false, nullsFirst: false })
        .order("title", { ascending: true })
        .limit(300),
      "documents",
    );
    return rows.map((row) => ({
      id: row.id,
      title: row.title,
      gradeName: one(row.grade)?.name_en ?? "",
      subjectName: one(row.subject)?.name_en ?? "",
      categoryCode: one(row.category)?.code ?? "",
      typeName: one(row.document_type)?.name_en ?? "",
      fileType: row.file_type,
    }));
  });
}

type SearchRow = {
  id: string;
  title: string;
  grade_name: string;
  subject_name: string;
  category_code: string;
  type_name: string;
  file_type: string | null;
};

function fromSearchRows(rows: unknown): DocumentSummary[] {
  return ((rows as SearchRow[] | null) ?? []).map((row) => ({
    id: row.id,
    title: row.title,
    gradeName: row.grade_name,
    subjectName: row.subject_name,
    categoryCode: row.category_code,
    typeName: row.type_name,
    fileType: row.file_type,
  }));
}

/** Most recently published documents. */
export function getRecentDocuments(limit = 6): Promise<LoadResult<DocumentSummary[]>> {
  return whenConfigured(() => cachedRecentDocuments(limit));
}

async function cachedRecentDocuments(limit: number): Promise<LoadResult<DocumentSummary[]>> {
  "use cache";
  cacheTag(CATALOGUE_TAG);
  return load("recent documents", async (db) =>
    fromSearchRows(unwrap(await db.rpc("search_documents", { p_query: "", p_limit: limit }), "recent documents")),
  );
}

/**
 * Title search (accent-insensitive). An empty query lists recent documents, optionally of
 * one category. The query is normalised by the caller so equivalent searches share a cache entry.
 */
export function searchDocuments(query: string, category: string | null): Promise<LoadResult<DocumentSummary[]>> {
  return whenConfigured(() => cachedSearch(query, category));
}

async function cachedSearch(query: string, category: string | null): Promise<LoadResult<DocumentSummary[]>> {
  "use cache";
  cacheTag(CATALOGUE_TAG);
  return load("search", async (db) =>
    fromSearchRows(
      unwrap(
        await db.rpc("search_documents", {
          p_query: query,
          ...(category ? { p_category: category } : {}),
          p_limit: 30,
        }),
        "search",
      ),
    ),
  );
}

/** One published document with its place in the catalogue. Null when not visible. */
export function getDocument(id: string): Promise<LoadResult<DocumentDetail | null>> {
  return whenConfigured(() => cachedDocument(id));
}

async function cachedDocument(id: string): Promise<LoadResult<DocumentDetail | null>> {
  "use cache";
  cacheTag(CATALOGUE_TAG);
  return load("document", async (db) => {
    if (!isDocumentId(id)) return null;
    const [document, access] = await Promise.all([
      db
        .from("documents")
        .select(
          "id, title, description, file_type, file_size_bytes, page_count, school_year, term, published_at, grade:grades(slug, name_en, cycle:cycles(code, name_en)), subject:subjects(slug, name_en), category:categories(code), document_type:document_types(name_en)",
        )
        .eq("id", id)
        .maybeSingle(),
      db.rpc("document_access", { p_document_id: id }),
    ]);
    const row = unwrapMaybe(document, "document") as DocumentRow | null;
    if (!row) return null;
    const grade = one(row.grade);
    const cycle = one(grade?.cycle);
    const subject = one(row.subject);
    return {
      id: row.id,
      title: row.title,
      description: row.description,
      fileType: row.file_type,
      gradeName: grade?.name_en ?? "",
      subjectName: subject?.name_en ?? "",
      categoryCode: one(row.category)?.code ?? "",
      typeName: one(row.document_type)?.name_en ?? "",
      grade: { slug: grade?.slug ?? "", name: grade?.name_en ?? "" },
      level: { code: cycle?.code ?? "", name: cycle?.name_en ?? "" },
      subject: { slug: subject?.slug ?? "", name: subject?.name_en ?? "" },
      fileSizeBytes: row.file_size_bytes,
      pageCount: row.page_count,
      schoolYear: row.school_year,
      term: row.term,
      publishedAt: row.published_at,
      access: (unwrapMaybe(access, "document access") ?? "none") as DocumentAccess,
    };
  });
}

/** Shape of the document query above (nested embeds are normalised with `one`). */
type DocumentRow = {
  id: string;
  title: string;
  description: string | null;
  file_type: string | null;
  file_size_bytes: number | null;
  page_count: number | null;
  school_year: number | null;
  term: number | null;
  published_at: string | null;
  grade: { slug: string; name_en: string; cycle: { code: string; name_en: string } | null } | null;
  subject: { slug: string; name_en: string } | null;
  category: { code: string } | null;
  document_type: { name_en: string } | null;
};

// FAQ -----------------------------------------------------------------------------------------

export function getFaq(): Promise<LoadResult<FaqItem[]>> {
  return whenConfigured(() => cachedFaq());
}

async function cachedFaq(): Promise<LoadResult<FaqItem[]>> {
  "use cache";
  cacheTag(CATALOGUE_TAG);
  return load("faq", async (db) =>
    unwrap(
      await db
        .from("faq_items")
        .select("id, question, answer")
        .eq("locale", "en")
        .order("sort_order")
        .order("created_at"),
      "faq",
    ),
  );
}
