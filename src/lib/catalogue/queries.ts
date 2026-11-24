import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import type { EnabledLocale } from "@/i18n/config";
import { isSupabaseConfigured } from "@/lib/env";
import { createSupabasePublicClient } from "@/lib/supabase/public";
import { gradeName } from "./taxonomy-names.mjs";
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
 * Language: every loader takes the locale and returns names in that language (the database holds
 * `name_fr` and `name_en`; grades use the Tunisian names of taxonomy-names.mjs). The locale is an
 * argument, so each language has its own cache entry.
 *
 * Freshness: content is managed directly in Supabase, so loaders use the `catalogue` cache profile
 * (next.config.ts: browsers reuse a page for 30 s, the server refreshes it in the background after
 * 60 s). Failures are cached for seconds only. All loaders carry the "catalogue" tag for on-demand
 * revalidation.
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

type Named = { name_fr: string; name_en: string };
type Ref<T> = T | T[] | null;

/** Name of a taxonomy row in the requested language. */
function localName(row: Named | null | undefined, locale: EnabledLocale): string {
  if (!row) return "";
  return locale === "fr" ? row.name_fr : row.name_en;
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
    cacheLife("catalogue");
    return { ok: true, data };
  } catch (error) {
    console.error(`[catalogue] ${label} failed:`, error instanceof Error ? error.message : error);
    cacheLife("seconds");
    return { ok: false, reason: "unavailable" };
  }
}

// Levels and grades -------------------------------------------------------------------------

/** School levels (cycles) with their grades and how many subjects each grade lists. */
export function getLevels(locale: EnabledLocale): Promise<LoadResult<Level[]>> {
  return whenConfigured(() => cachedLevels(locale));
}

async function cachedLevels(locale: EnabledLocale): Promise<LoadResult<Level[]>> {
  "use cache";
  cacheTag(CATALOGUE_TAG);
  return load("levels", async (db) => {
    const [cycles, grades, curriculum] = await Promise.all([
      db.from("cycles").select("id, code, name_fr, name_en").order("sort_order"),
      db.from("grades").select("id, cycle_id, slug, code, name_fr, name_en").order("sort_order"),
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
      name: localName(cycle, locale),
      grades: gradeRows
        .filter((grade) => grade.cycle_id === cycle.id)
        .map((grade) => ({
          slug: grade.slug,
          code: grade.code,
          name: gradeName(grade.code, locale, grade),
          subjectCount: subjectsByGrade.get(grade.id)?.size ?? 0,
        })),
    }));
  });
}

async function readGrade(db: PublicClient, slug: string, locale: EnabledLocale): Promise<Grade | null> {
  // Awaited into a variable first: passed inline, maybeSingle()'s generic would be inferred
  // from unwrapMaybe's parameter type instead of the select string.
  const result = await db
    .from("grades")
    .select("id, slug, code, name_fr, name_en, cycle:cycles(code, name_fr, name_en)")
    .eq("slug", slug)
    .maybeSingle();
  const row = unwrapMaybe(result, "grade");
  if (!row) return null;
  const cycle = one(row.cycle);
  return {
    id: row.id,
    slug: row.slug,
    code: row.code,
    name: gradeName(row.code, locale, row),
    level: { code: cycle?.code ?? "", name: localName(cycle, locale) },
  };
}

type GradeWithSubjects = { grade: Grade; subjects: SubjectSummary[] };

/** A grade and the subjects (courses) it lists, in display order. Null when unknown. */
export function getGradeWithSubjects(
  locale: EnabledLocale,
  gradeSlug: string,
): Promise<LoadResult<GradeWithSubjects | null>> {
  return whenConfigured(() => cachedGradeWithSubjects(locale, gradeSlug));
}

async function cachedGradeWithSubjects(
  locale: EnabledLocale,
  gradeSlug: string,
): Promise<LoadResult<GradeWithSubjects | null>> {
  "use cache";
  cacheTag(CATALOGUE_TAG);
  return load("grade", async (db) => {
    if (!SLUG_RE.test(gradeSlug)) return null;
    const grade = await readGrade(db, gradeSlug, locale);
    if (!grade) return null;
    const rows = unwrap(
      await db
        .from("curriculum")
        .select("sort_order, subject:subjects(id, slug, name_fr, name_en, sort_order)")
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
      subjects.push({ slug: subject.slug, name: localName(subject, locale) });
    }
    return { grade, subjects };
  });
}

// Courses and documents --------------------------------------------------------------------

/** A course (subject taught in a grade). Null when the grade does not list that subject. */
export function getCourse(
  locale: EnabledLocale,
  gradeSlug: string,
  subjectSlug: string,
): Promise<LoadResult<Course | null>> {
  return whenConfigured(() => cachedCourse(locale, gradeSlug, subjectSlug));
}

async function cachedCourse(
  locale: EnabledLocale,
  gradeSlug: string,
  subjectSlug: string,
): Promise<LoadResult<Course | null>> {
  "use cache";
  cacheTag(CATALOGUE_TAG);
  return load("course", async (db) => {
    if (!SLUG_RE.test(gradeSlug) || !SLUG_RE.test(subjectSlug)) return null;
    const [grade, subject] = await Promise.all([
      readGrade(db, gradeSlug, locale),
      db.from("subjects").select("id, slug, name_fr, name_en").eq("slug", subjectSlug).maybeSingle(),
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
      subject: { id: subjectRow.id, slug: subjectRow.slug, name: localName(subjectRow, locale) },
      description,
    };
  });
}

/** What a document row needs to show in a list: names, type, trimester, format. */
const SUMMARY_SELECT =
  "id, title, file_type, term, grade:grades(code, name_fr, name_en), subject:subjects(name_fr, name_en), category:categories(code), document_type:document_types(code, name_fr, name_en)";

type SummaryRow = {
  id: string;
  title: string;
  file_type: string | null;
  term: number | null;
  grade: Ref<{ code: string } & Named>;
  subject: Ref<Named>;
  category: Ref<{ code: string }>;
  document_type: Ref<{ code: string } & Named>;
};

function toSummary(row: SummaryRow, locale: EnabledLocale): DocumentSummary {
  const grade = one(row.grade);
  const type = one(row.document_type);
  return {
    id: row.id,
    title: row.title,
    gradeName: grade ? gradeName(grade.code, locale, grade) : "",
    subjectName: localName(one(row.subject), locale),
    categoryCode: one(row.category)?.code ?? "",
    typeCode: type?.code ?? "",
    typeName: localName(type, locale),
    term: row.term,
    fileType: row.file_type,
  };
}

/** Every published document of a course, in display order (all categories). */
export function getCourseDocuments(
  locale: EnabledLocale,
  gradeId: number,
  subjectId: number,
): Promise<LoadResult<DocumentSummary[]>> {
  return whenConfigured(() => cachedCourseDocuments(locale, gradeId, subjectId));
}

async function cachedCourseDocuments(
  locale: EnabledLocale,
  gradeId: number,
  subjectId: number,
): Promise<LoadResult<DocumentSummary[]>> {
  "use cache";
  cacheTag(CATALOGUE_TAG);
  return load("course documents", async (db) => {
    const rows = unwrap(
      await db
        .from("documents")
        .select(SUMMARY_SELECT)
        .eq("grade_id", gradeId)
        .eq("subject_id", subjectId)
        .order("sort_order", { ascending: true })
        .order("published_at", { ascending: false, nullsFirst: false })
        .order("title", { ascending: true })
        .limit(300),
      "documents",
    );
    return rows.map((row) => toSummary(row, locale));
  });
}

/**
 * Rows of documents by id, in the order of `ids`. `search_documents()` ranks and filters but only
 * returns English names, so lists load the full row (names in the right language, type, trimester)
 * with a second query. RLS still applies: only published documents come back.
 */
async function hydrateDocuments(db: PublicClient, ids: string[], locale: EnabledLocale): Promise<DocumentSummary[]> {
  if (ids.length === 0) return [];
  const rows = unwrap(await db.from("documents").select(SUMMARY_SELECT).in("id", ids), "documents by id");
  const byId = new Map(rows.map((row) => [row.id, toSummary(row, locale)]));
  return ids.flatMap((id) => byId.get(id) ?? []);
}

async function searchIds(
  db: PublicClient,
  query: string,
  category: string | null,
  limit: number,
): Promise<string[]> {
  const result = await db.rpc("search_documents", {
    p_query: query,
    ...(category ? { p_category: category } : {}),
    p_limit: limit,
  });
  const rows = unwrap(result as QueryResult<Array<{ id: string }>>, "search");
  return rows.map((row) => row.id);
}

/** Most recently published documents. */
export function getRecentDocuments(locale: EnabledLocale, limit = 6): Promise<LoadResult<DocumentSummary[]>> {
  return whenConfigured(() => cachedRecentDocuments(locale, limit));
}

async function cachedRecentDocuments(locale: EnabledLocale, limit: number): Promise<LoadResult<DocumentSummary[]>> {
  "use cache";
  cacheTag(CATALOGUE_TAG);
  return load("recent documents", async (db) => hydrateDocuments(db, await searchIds(db, "", null, limit), locale));
}

/**
 * Title search (accent-insensitive). An empty query lists recent documents, optionally of
 * one category. The query is normalised by the caller so equivalent searches share a cache entry.
 */
export function searchDocuments(
  locale: EnabledLocale,
  query: string,
  category: string | null,
): Promise<LoadResult<DocumentSummary[]>> {
  return whenConfigured(() => cachedSearch(locale, query, category));
}

async function cachedSearch(
  locale: EnabledLocale,
  query: string,
  category: string | null,
): Promise<LoadResult<DocumentSummary[]>> {
  "use cache";
  cacheTag(CATALOGUE_TAG);
  return load("search", async (db) => hydrateDocuments(db, await searchIds(db, query, category, 30), locale));
}

/** One published document with its place in the catalogue. Null when not visible. */
export function getDocument(locale: EnabledLocale, id: string): Promise<LoadResult<DocumentDetail | null>> {
  return whenConfigured(() => cachedDocument(locale, id));
}

async function cachedDocument(locale: EnabledLocale, id: string): Promise<LoadResult<DocumentDetail | null>> {
  "use cache";
  cacheTag(CATALOGUE_TAG);
  return load("document", async (db) => {
    if (!isDocumentId(id)) return null;
    const [document, access] = await Promise.all([
      db
        .from("documents")
        .select(
          "id, title, description, file_type, file_size_bytes, page_count, school_year, term, published_at, grade:grades(slug, code, name_fr, name_en, cycle:cycles(code, name_fr, name_en)), subject:subjects(slug, name_fr, name_en), category:categories(code), document_type:document_types(code, name_fr, name_en)",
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
    const summary = toSummary(row, locale);
    return {
      ...summary,
      description: row.description,
      grade: { slug: grade?.slug ?? "", name: summary.gradeName },
      level: { code: cycle?.code ?? "", name: localName(cycle, locale) },
      subject: { slug: subject?.slug ?? "", name: summary.subjectName },
      fileSizeBytes: row.file_size_bytes,
      pageCount: row.page_count,
      schoolYear: row.school_year,
      publishedAt: row.published_at,
      access: (unwrapMaybe(access, "document access") ?? "none") as DocumentAccess,
    };
  });
}

/** Shape of the document query above (nested embeds are normalised with `one`). */
type DocumentRow = Omit<SummaryRow, "grade" | "subject"> & {
  description: string | null;
  file_size_bytes: number | null;
  page_count: number | null;
  school_year: number | null;
  published_at: string | null;
  grade: Ref<{ slug: string; code: string; cycle: Ref<{ code: string } & Named> } & Named>;
  subject: Ref<{ slug: string } & Named>;
};

// FAQ -----------------------------------------------------------------------------------------

/** FAQ entries written for this language (`faq_items.locale`). */
export function getFaq(locale: EnabledLocale): Promise<LoadResult<FaqItem[]>> {
  return whenConfigured(() => cachedFaq(locale));
}

async function cachedFaq(locale: EnabledLocale): Promise<LoadResult<FaqItem[]>> {
  "use cache";
  cacheTag(CATALOGUE_TAG);
  return load("faq", async (db) =>
    unwrap(
      await db
        .from("faq_items")
        .select("id, question, answer")
        .eq("locale", locale)
        .order("sort_order")
        .order("created_at"),
      "faq",
    ),
  );
}
