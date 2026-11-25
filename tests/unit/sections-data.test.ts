import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { documentsForScope, resolveCourse, resolveSection, subjectsForSection } from "@/lib/catalogue/sections";

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ cacheLife: vi.fn(), cacheTag: vi.fn() }));

/**
 * The catalogue loaders against a stand-in for Supabase, with rows shaped like the real tables:
 * the actual `sections` codes and names (taxonomy), and curriculum rows that are TEST DATA.
 * Together with sections.test.ts this follows a grade → section → subject → documents path.
 */

type Result = { data: unknown; error: { message: string } | null };

function fakeQuery(result: Result) {
  const builder: Record<string, unknown> = {};
  for (const method of ["select", "eq", "in", "order", "limit", "maybeSingle"]) builder[method] = () => builder;
  builder.then = (resolve: (value: unknown) => unknown, reject: (reason: unknown) => unknown) => Promise.resolve(result).then(resolve, reject);
  return builder;
}

const SECTION_ROWS = {
  maths: { code: "maths", name_fr: "Mathématiques", name_en: "Mathematics", sort_order: 5 },
  exp: { code: "sciences_exp", name_fr: "Sciences expérimentales", name_en: "Experimental Sciences", sort_order: 6 },
  tech: { code: "sciences_tech", name_fr: "Sciences techniques", name_en: "Technical Sciences", sort_order: 8 },
};
const SUBJECT_ROWS = {
  arabic: { id: 1, slug: "arabic", name_fr: "Arabe", name_en: "Arabic", sort_order: 1 },
  physics: { id: 5, slug: "physics", name_fr: "Sciences physiques", name_en: "Physics", sort_order: 5 },
  technology: { id: 7, slug: "technology", name_fr: "Technologie", name_en: "Technology", sort_order: 7 },
};
const GRADE_ROW = {
  id: 21,
  slug: "baccalaureate",
  code: "4s",
  name_fr: "4ème année secondaire (Bac)",
  name_en: "Baccalaureate",
  cycle: { code: "secondaire", name_fr: "Enseignement secondaire", name_en: "High School" },
};

/** Listed out of order on purpose: the loader must sort sections by the taxonomy's order. */
const CURRICULUM = [
  { sort_order: 1, description: null, subject: SUBJECT_ROWS.arabic, section: null },
  { sort_order: 5, description: "Physique SE", subject: SUBJECT_ROWS.physics, section: SECTION_ROWS.exp },
  { sort_order: 7, description: null, subject: SUBJECT_ROWS.technology, section: SECTION_ROWS.tech },
  { sort_order: 5, description: null, subject: SUBJECT_ROWS.physics, section: SECTION_ROWS.maths },
  { sort_order: 5, description: "Physique commune", subject: SUBJECT_ROWS.physics, section: null },
];

describe("section data from the catalogue loaders", () => {
  const original = { ...process.env };
  let tables: Record<string, Result>;

  beforeEach(() => {
    process.env.NEXT_PUBLIC_SUPABASE_URL = "https://abcdefgh.supabase.co";
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = "sb_publishable_0123456789abcdef";
    tables = {};
    vi.doMock("@/lib/supabase/public", () => ({
      createSupabasePublicClient: () => ({
        from: (table: string) => fakeQuery(tables[table] ?? { data: [], error: null }),
        rpc: () => Promise.resolve({ data: null, error: null }),
      }),
    }));
  });

  afterEach(() => {
    process.env = { ...original };
    vi.resetModules();
    vi.doUnmock("@/lib/supabase/public");
  });

  it("counts a grade's sections next to its subjects, so the Explorer can say '3 sections'", async () => {
    tables.cycles = { data: [{ id: 2, code: "secondaire", name_fr: "Enseignement secondaire", name_en: "High School" }], error: null };
    tables.grades = {
      data: [
        { id: 20, cycle_id: 2, slug: "freshman", code: "1s", name_fr: "1ère année secondaire", name_en: "Freshman" },
        { id: 21, cycle_id: 2, slug: "baccalaureate", code: "4s", name_fr: "Bac", name_en: "Baccalaureate" },
      ],
      error: null,
    };
    tables.curriculum = {
      data: [
        { grade_id: 20, subject_id: 1, section_id: null },
        { grade_id: 21, subject_id: 1, section_id: null },
        { grade_id: 21, subject_id: 5, section_id: 6 },
        { grade_id: 21, subject_id: 5, section_id: 8 },
        { grade_id: 21, subject_id: 7, section_id: 8 },
      ],
      error: null,
    };
    const { getLevels } = await import("@/lib/catalogue/queries");
    const result = await getLevels("fr");
    const grades = result.ok ? result.data[0].grades : [];
    expect(grades.find((g) => g.slug === "freshman")).toMatchObject({ subjectCount: 1, sectionCount: 0 });
    expect(grades.find((g) => g.slug === "baccalaureate")).toMatchObject({ subjectCount: 3, sectionCount: 2 });
  });

  it("counts the sections the taxonomy gives a grade even when no curriculum row names one", async () => {
    tables.cycles = { data: [{ id: 2, code: "secondaire", name_fr: "Enseignement secondaire", name_en: "High School" }], error: null };
    tables.grades = {
      data: [
        { id: 20, cycle_id: 2, slug: "freshman", code: "1s", name_fr: "1ère année secondaire", name_en: "Freshman" },
        { id: 21, cycle_id: 2, slug: "baccalaureate", code: "4s", name_fr: "Bac", name_en: "Baccalaureate" },
      ],
      error: null,
    };
    // The state of the dev project before the curriculum was refined: every row is grade-wide.
    tables.curriculum = {
      data: [
        { grade_id: 20, subject_id: 1, section_id: null },
        { grade_id: 21, subject_id: 1, section_id: null },
        { grade_id: 21, subject_id: 5, section_id: null },
      ],
      error: null,
    };
    tables.grade_sections = {
      data: [
        { grade_id: 21, section_id: 5 },
        { grade_id: 21, section_id: 6 },
        { grade_id: 21, section_id: 8 },
      ],
      error: null,
    };
    const { getLevels } = await import("@/lib/catalogue/queries");
    const result = await getLevels("fr");
    const grades = result.ok ? result.data[0].grades : [];
    expect(grades.find((g) => g.slug === "freshman")).toMatchObject({ subjectCount: 1, sectionCount: 0 });
    expect(grades.find((g) => g.slug === "baccalaureate")).toMatchObject({ subjectCount: 2, sectionCount: 3 });
  });

  it("asks a grade with tracks to choose a section even while its curriculum is grade-wide (no silent fallback)", async () => {
    tables.grades = { data: GRADE_ROW, error: null };
    tables.grade_sections = {
      data: [{ section: SECTION_ROWS.tech }, { section: SECTION_ROWS.maths }, { section: SECTION_ROWS.exp }],
      error: null,
    };
    tables.curriculum = { data: [{ sort_order: 1, description: null, subject: SUBJECT_ROWS.arabic, section: null }], error: null };
    const { getGradeCurriculum } = await import("@/lib/catalogue/queries");
    const result = await getGradeCurriculum("fr", "baccalaureate");
    if (!result.ok || !result.data) throw new Error("grade not loaded");
    expect(result.data.sections.map((s) => s.code)).toEqual(["maths", "sciences_exp", "sciences_tech"]);
    // Without a choice nothing is listed; the page then shows the chooser, never the grade-wide list.
    const { sections, entries } = result.data;
    expect(resolveSection(sections, null)).toEqual({ kind: "choose", unknown: false });
    expect(subjectsForSection(entries, sections, null)).toEqual([]);
  });

  it("gives a course the grade's taxonomy sections too, so its page asks for a section", async () => {
    tables.grades = { data: GRADE_ROW, error: null };
    tables.subjects = { data: SUBJECT_ROWS.physics, error: null };
    tables.grade_sections = { data: [{ section: SECTION_ROWS.maths }, { section: SECTION_ROWS.tech }], error: null };
    tables.curriculum = { data: [{ subject_id: 5, description: null, section: SECTION_ROWS.maths }], error: null };
    const { getCourse } = await import("@/lib/catalogue/queries");
    const result = await getCourse("fr", "baccalaureate", "physics");
    if (!result.ok || !result.data) throw new Error("course not loaded");
    expect(result.data.sections.map((s) => s.code)).toEqual(["maths", "sciences_tech"]);
    expect(resolveCourse(result.data, null)).toEqual({ status: "choose_section" });
    // A section of the grade whose curriculum does not list the subject does not get the course.
    expect(resolveCourse(result.data, "sciences_tech")).toEqual({ status: "not_found" });
  });

  it("returns a grade's curriculum with its sections (taxonomy order, named in the language asked)", async () => {
    tables.grades = { data: GRADE_ROW, error: null };
    tables.curriculum = { data: CURRICULUM, error: null };
    const { getGradeCurriculum } = await import("@/lib/catalogue/queries");

    const fr = await getGradeCurriculum("fr", "baccalaureate");
    expect(fr.ok && fr.data?.sections).toEqual([
      { code: "maths", name: "Mathématiques" },
      { code: "sciences_exp", name: "Sciences expérimentales" },
      { code: "sciences_tech", name: "Sciences techniques" },
    ]);
    const en = await getGradeCurriculum("en", "baccalaureate");
    expect(en.ok && en.data?.sections.map((s) => s.name)).toEqual(["Mathematics", "Experimental Sciences", "Technical Sciences"]);
    // The section labels students read are the database's own, never invented here.
    expect(JSON.stringify(en)).not.toMatch(/Mathématiques|Sciences expérimentales/);
    expect(fr.ok && fr.data?.entries.map((e) => [e.subject.slug, e.sectionCode])).toEqual([
      ["arabic", null],
      ["physics", "sciences_exp"],
      ["technology", "sciences_tech"],
      ["physics", "maths"],
      ["physics", null],
    ]);
  });

  it("scopes the subjects of that grade to the section chosen", async () => {
    tables.grades = { data: GRADE_ROW, error: null };
    tables.curriculum = { data: CURRICULUM, error: null };
    const { getGradeCurriculum } = await import("@/lib/catalogue/queries");
    const result = await getGradeCurriculum("fr", "baccalaureate");
    if (!result.ok || !result.data) throw new Error("grade not loaded");
    const { sections, entries } = result.data;
    const names = (code: string | null) => subjectsForSection(entries, sections, code).map((s) => s.name);
    expect(names("maths")).toEqual(["Arabe", "Sciences physiques"]);
    expect(names("sciences_tech")).toEqual(["Arabe", "Sciences physiques", "Technologie"]);
    expect(names(null)).toEqual([]);
  });

  it("returns a course with its rows and the grade's sections, and resolves it per section", async () => {
    tables.grades = { data: GRADE_ROW, error: null };
    tables.subjects = { data: SUBJECT_ROWS.physics, error: null };
    tables.curriculum = {
      data: CURRICULUM.map((row) => ({ subject_id: row.subject.id, description: row.description, section: row.section })),
      error: null,
    };
    const { getCourse } = await import("@/lib/catalogue/queries");
    const result = await getCourse("fr", "baccalaureate", "physics");
    if (!result.ok || !result.data) throw new Error("course not loaded");
    expect(result.data.sections.map((s) => s.code)).toEqual(["maths", "sciences_exp", "sciences_tech"]);
    expect(result.data.variants.map((v) => v.sectionCode).sort()).toEqual(["maths", "sciences_exp"].concat([null as unknown as string]).sort());
    expect(resolveCourse(result.data, "sciences_exp")).toMatchObject({ status: "found", description: "Physique SE" });
    expect(resolveCourse(result.data, "sciences_tech")).toMatchObject({ status: "found", description: "Physique commune" });
    expect(resolveCourse(result.data, null)).toEqual({ status: "choose_section" });
  });

  it("tags every document with its section and keeps the sections' exams apart", async () => {
    const row = (id: string, section: (typeof SECTION_ROWS)[keyof typeof SECTION_ROWS] | null, term: number) => ({
      id,
      title: id,
      file_type: "pdf",
      term,
      grade: { code: "4s", name_fr: "Bac", name_en: "Baccalaureate" },
      subject: { name_fr: "Sciences physiques", name_en: "Physics" },
      section,
      category: { code: "exams" },
      document_type: { code: "devoir_controle", name_fr: "Devoir de contrôle", name_en: "Progress test" },
    });
    tables.documents = {
      data: [row("maths-dc1", SECTION_ROWS.maths, 1), row("exp-dc1", SECTION_ROWS.exp, 1), row("shared-dc2", null, 2)],
      error: null,
    };
    const { getCourseDocuments } = await import("@/lib/catalogue/queries");
    const fr = await getCourseDocuments("fr", 21, 5);
    const en = await getCourseDocuments("en", 21, 5);
    if (!fr.ok || !en.ok) throw new Error("documents not loaded");
    expect(fr.data.map((d) => [d.id, d.sectionCode, d.sectionName])).toEqual([
      ["maths-dc1", "maths", "Mathématiques"],
      ["exp-dc1", "sciences_exp", "Sciences expérimentales"],
      ["shared-dc2", null, null],
    ]);
    expect(en.data.map((d) => d.sectionName)).toEqual(["Mathematics", "Experimental Sciences", null]);

    // What the course page then shows for one section: its own exams only (the course is not shared).
    const scope = { gradeHasSections: true, sectionCode: "sciences_exp", sharedCourse: false };
    expect(documentsForScope(fr.data, scope).map((d) => d.id)).toEqual(["exp-dc1"]);
  });
});
