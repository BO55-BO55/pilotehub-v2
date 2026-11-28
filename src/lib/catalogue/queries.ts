import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import type { EnabledLocale } from "@/i18n/config";
import { isSupabaseConfigured } from "@/lib/env";
import type { SchoolGrade } from "@/lib/accounts/school";
import { createSupabasePublicClient } from "@/lib/supabase/public";
import type { DocumentRef } from "./sections";
import { gradeName } from "./taxonomy-names.mjs";
import type {
  Course,
  CurriculumEntry,
  DocumentAccess,
  DocumentDetail,
  DocumentSummary,
  FaqItem,
  Grade,
  GradeCurriculum,
  Level,
  LoadResult,
  Section,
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

/**
 * School levels (cycles) with their grades, how many subjects each grade lists and how many sections
 * it has. A grade's sections are the ones the taxonomy gives it (`grade_sections`) plus any a
 * curriculum row names, so a grade with tracks asks for a choice even before its subjects are listed.
 */
export function getLevels(locale: EnabledLocale): Promise<LoadResult<Level[]>> {
  return whenConfigured(() => cachedLevels(locale));
}

async function cachedLevels(locale: EnabledLocale): Promise<LoadResult<Level[]>> {
  "use cache";
  cacheTag(CATALOGUE_TAG);
  return load("levels", async (db) => {
    const [cycles, grades, curriculum, gradeSections] = await Promise.all([
      db.from("cycles").select("id, code, name_fr, name_en").order("sort_order"),
      db.from("grades").select("id, cycle_id, slug, code, name_fr, name_en").order("sort_order"),
      db.from("curriculum").select("grade_id, subject_id, section_id"),
      db.from("grade_sections").select("grade_id, section_id"),
    ]);
    const subjectsByGrade = new Map<number, Set<number>>();
    const sectionsByGrade = new Map<number, Set<number>>();
    const addSection = (gradeId: number, sectionId: number) => {
      const sections = sectionsByGrade.get(gradeId) ?? new Set<number>();
      sections.add(sectionId);
      sectionsByGrade.set(gradeId, sections);
    };
    for (const row of unwrap(curriculum, "curriculum")) {
      const subjects = subjectsByGrade.get(row.grade_id) ?? new Set<number>();
      subjects.add(row.subject_id);
      subjectsByGrade.set(row.grade_id, subjects);
      if (typeof row.section_id === "number") addSection(row.grade_id, row.section_id);
    }
    for (const row of unwrap(gradeSections, "grade sections")) addSection(row.grade_id, row.section_id);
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
          sectionCount: sectionsByGrade.get(grade.id)?.size ?? 0,
        })),
    }));
  });
}

/**
 * Every grade a student can choose at onboarding, in order, with the sections the taxonomy gives it
 * (`grade_sections`) and how many subjects each section lists (its own curriculum rows plus the rows
 * shared by the whole grade). Public taxonomy only: no account data.
 */
export function getSchoolOptions(locale: EnabledLocale): Promise<LoadResult<SchoolGrade[]>> {
  return whenConfigured(() => cachedSchoolOptions(locale));
}

async function cachedSchoolOptions(locale: EnabledLocale): Promise<LoadResult<SchoolGrade[]>> {
  "use cache";
  cacheTag(CATALOGUE_TAG);
  return load("school options", async (db) => {
    const [grades, gradeSections, curriculum] = await Promise.all([
      db.from("grades").select("id, slug, code, name_fr, name_en, cycle:cycles(name_fr, name_en)").order("sort_order"),
      db.from("grade_sections").select("grade_id, section:sections(id, code, name_fr, name_en, sort_order)"),
      db.from("curriculum").select("grade_id, subject_id, section_id"),
    ]);
    const curriculumRows = unwrap(curriculum, "curriculum");
    const subjects = (gradeId: number, sectionId: number | null) =>
      new Set(
        curriculumRows
          .filter((row) => row.grade_id === gradeId && (row.section_id === null || row.section_id === sectionId))
          .map((row) => row.subject_id),
      ).size;
    const sectionRows = unwrap(gradeSections, "grade sections");
    return unwrap(grades, "grades").map((grade) => ({
      id: grade.id,
      slug: grade.slug,
      code: grade.code,
      name: gradeName(grade.code, locale, grade),
      levelName: localName(one(grade.cycle), locale),
      subjectCount: subjects(grade.id, null),
      sections: sectionRows
        .filter((row) => row.grade_id === grade.id)
        .map((row) => one(row.section))
        .filter((section): section is NonNullable<typeof section> => section !== null)
        .sort((a, b) => a.sort_order - b.sort_order)
        .map((section) => ({
          id: section.id,
          code: section.code,
          name: localName(section, locale),
          subjectCount: subjects(grade.id, section.id),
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

/** A section row as embedded in curriculum and document queries. */
type SectionRow = { code: string; sort_order?: number } & Named;

function toSection(row: SectionRow, locale: EnabledLocale): Section {
  return { code: row.code, name: localName(row, locale) };
}

/** The sections that appear in a list of rows (curriculum or grade_sections), in the taxonomy's display order. */
function sectionsOf(rows: Array<{ section: Ref<SectionRow> }>, locale: EnabledLocale): Section[] {
  const byCode = new Map<string, SectionRow>();
  for (const row of rows) {
    const section = one(row.section);
    if (section) byCode.set(section.code, section);
  }
  return [...byCode.values()].sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0)).map((row) => toSection(row, locale));
}

/**
 * The sections the taxonomy gives a grade (`grade_sections`): what makes it a grade with tracks. It
 * does not depend on which subjects are listed, so a grade never falls back to one shared catalogue
 * just because a section's curriculum is still empty.
 */
async function readGradeSections(db: PublicClient, gradeId: number): Promise<Array<{ section: Ref<SectionRow> }>> {
  const result = await db
    .from("grade_sections")
    .select("section:sections(code, name_fr, name_en, sort_order)")
    .eq("grade_id", gradeId);
  return unwrap(result, "grade sections");
}

/**
 * A grade with its curriculum: every row (a subject for one section, or for all of them) and the
 * sections the grade offers. Which subjects a student sees is decided from this in sections.ts.
 * Null when the grade is unknown.
 */
export function getGradeCurriculum(
  locale: EnabledLocale,
  gradeSlug: string,
): Promise<LoadResult<GradeCurriculum | null>> {
  return whenConfigured(() => cachedGradeCurriculum(locale, gradeSlug));
}

async function cachedGradeCurriculum(
  locale: EnabledLocale,
  gradeSlug: string,
): Promise<LoadResult<GradeCurriculum | null>> {
  "use cache";
  cacheTag(CATALOGUE_TAG);
  return load("grade", async (db) => {
    if (!SLUG_RE.test(gradeSlug)) return null;
    const grade = await readGrade(db, gradeSlug, locale);
    if (!grade) return null;
    const [rows, gradeSections] = await Promise.all([
      db
        .from("curriculum")
        .select(
          "sort_order, description, subject:subjects(id, slug, name_fr, name_en, sort_order), section:sections(code, name_fr, name_en, sort_order)",
        )
        .eq("grade_id", grade.id)
        .order("sort_order")
        .then((result) => unwrap(result, "curriculum")),
      readGradeSections(db, grade.id),
    ]);
    const entries: CurriculumEntry[] = [];
    for (const row of rows) {
      const subject = one(row.subject);
      if (!subject) continue;
      entries.push({
        subject: { slug: subject.slug, name: localName(subject, locale) },
        sectionCode: one(row.section)?.code ?? null,
        sortOrder: row.sort_order,
        description: row.description,
      });
    }
    return { grade, sections: sectionsOf([...gradeSections, ...rows], locale), entries };
  });
}

// Courses and documents --------------------------------------------------------------------

/**
 * A course (subject taught in a grade) with its curriculum rows and the grade's sections. Null when
 * the grade does not list the subject. Which row applies to a student is decided by the chosen
 * section, in sections.ts (`resolveCourse`), so this one entry serves every section's page.
 */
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
    // All of the grade's rows: this subject's rows among them, and (with the taxonomy's) its sections.
    const [rows, gradeSections] = await Promise.all([
      db
        .from("curriculum")
        .select("subject_id, description, section:sections(code, name_fr, name_en, sort_order)")
        .eq("grade_id", grade.id)
        .then((result) => unwrap(result, "curriculum")),
      readGradeSections(db, grade.id),
    ]);
    const variants = rows
      .filter((row) => row.subject_id === subjectRow.id)
      .map((row) => ({ sectionCode: one(row.section)?.code ?? null, description: row.description }));
    if (variants.length === 0) return null;
    return {
      grade,
      subject: { id: subjectRow.id, slug: subjectRow.slug, name: localName(subjectRow, locale) },
      sections: sectionsOf([...gradeSections, ...rows], locale),
      variants,
    };
  });
}

/** What a document row needs to show in a list: names, type, trimester, format. */
const SUMMARY_SELECT =
  "id, title, file_type, term, grade:grades(code, name_fr, name_en), subject:subjects(name_fr, name_en), section:sections(code, name_fr, name_en), category:categories(code), document_type:document_types(code, name_fr, name_en)";

type SummaryRow = {
  id: string;
  title: string;
  file_type: string | null;
  term: number | null;
  grade: Ref<{ code: string } & Named>;
  subject: Ref<Named>;
  section: Ref<SectionRow>;
  category: Ref<{ code: string }>;
  document_type: Ref<{ code: string } & Named>;
};

function toSummary(row: SummaryRow, locale: EnabledLocale): DocumentSummary {
  const grade = one(row.grade);
  const type = one(row.document_type);
  const section = one(row.section);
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
    sectionCode: section?.code ?? null,
    sectionName: section ? localName(section, locale) : null,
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
          "id, title, description, file_type, file_size_bytes, page_count, school_year, term, published_at, grade:grades(slug, code, name_fr, name_en, cycle:cycles(code, name_fr, name_en)), subject:subjects(slug, name_fr, name_en), section:sections(code, name_fr, name_en), category:categories(code), document_type:document_types(code, name_fr, name_en)",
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

/**
 * Where a grade's published documents sit (subject and section), for the document counts on the
 * grade page. Nothing else is read, so the entry stays small; a failure only hides the counts.
 */
export function getGradeDocumentRefs(gradeId: number): Promise<LoadResult<DocumentRef[]>> {
  return whenConfigured(() => cachedGradeDocumentRefs(gradeId));
}

async function cachedGradeDocumentRefs(gradeId: number): Promise<LoadResult<DocumentRef[]>> {
  "use cache";
  cacheTag(CATALOGUE_TAG);
  return load("grade documents", async (db) => {
    const rows = unwrap(
      await db.from("documents").select("subject:subjects(slug), section:sections(code)").eq("grade_id", gradeId).limit(2000),
      "documents",
    );
    return rows.flatMap((row) => {
      const subject = one(row.subject);
      return subject ? [{ subjectSlug: subject.slug, sectionCode: one(row.section)?.code ?? null }] : [];
    });
  });
}
