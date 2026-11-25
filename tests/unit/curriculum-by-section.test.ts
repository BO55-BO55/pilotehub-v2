import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { documentsForScope, resolveCourse, resolveSection, subjectsForSection } from "@/lib/catalogue/sections";
import type { DocumentSummary } from "@/lib/catalogue/types";

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ cacheLife: vi.fn(), cacheTag: vi.fn() }));

/**
 * The REAL taxonomy and the REAL curriculum-by-section migration (supabase/migrations/
 * 20261125000100_curriculum_by_section.sql), not invented sections: the section and subject rows below
 * are copied from the dev project (`sections`, `subjects`, `grade_sections`), the curriculum rows are
 * read from the migration file itself, and the expectations are the Ministry of Education's tables the
 * migration cites, written here by SUBJECT (the tables' rows) while the migration is written by
 * SECTION (their columns): a typo in either shows up as a difference.
 *
 *  [G1] orientation guide 2017-18, 1st year  - subjects of each 2ème-year filière
 *  [G2] orientation guide 2017-18, 2nd year  - subjects of each section in 3ème and 4ème
 *  [B6] Bac 2026 written-test calendar        - confirms 4ème; the only source for Sport
 */

// -- The real taxonomy (dev project) --------------------------------------------------------------

const SECTIONS = [
  { id: 1, code: "sciences", name_fr: "Sciences", name_en: "Sciences", sort_order: 1 },
  { id: 2, code: "lettres", name_fr: "Lettres", name_en: "Arts", sort_order: 2 },
  { id: 3, code: "eco_services", name_fr: "Économie et Services", name_en: "Economics & Services", sort_order: 3 },
  { id: 4, code: "tech_info", name_fr: "Technologies de l'informatique", name_en: "IT Technologies", sort_order: 4 },
  { id: 5, code: "maths", name_fr: "Mathématiques", name_en: "Mathematics", sort_order: 5 },
  { id: 6, code: "sciences_exp", name_fr: "Sciences expérimentales", name_en: "Experimental Sciences", sort_order: 6 },
  { id: 7, code: "eco_gestion", name_fr: "Économie et Gestion", name_en: "Economics & Management", sort_order: 7 },
  { id: 8, code: "sciences_tech", name_fr: "Sciences techniques", name_en: "Technical Sciences", sort_order: 8 },
  { id: 9, code: "sciences_info", name_fr: "Sciences de l'informatique", name_en: "Computer Science", sort_order: 9 },
  { id: 10, code: "sport", name_fr: "Sport", name_en: "Sport", sort_order: 10 },
];

const SUBJECTS = [
  { id: 1, slug: "arabic", name_fr: "Arabe", name_en: "Arabic", sort_order: 1 },
  { id: 2, slug: "french", name_fr: "Français", name_en: "French", sort_order: 2 },
  { id: 3, slug: "english", name_fr: "Anglais", name_en: "English", sort_order: 3 },
  { id: 4, slug: "math", name_fr: "Mathématiques", name_en: "Math", sort_order: 4 },
  { id: 5, slug: "physics", name_fr: "Sciences physiques", name_en: "Physics", sort_order: 5 },
  { id: 6, slug: "science", name_fr: "Sciences de la vie et de la Terre", name_en: "Science", sort_order: 6 },
  { id: 7, slug: "technology", name_fr: "Technologie", name_en: "Technology", sort_order: 7 },
  { id: 8, slug: "computer-science", name_fr: "Informatique", name_en: "Computer Science", sort_order: 8 },
  { id: 9, slug: "islamic-education", name_fr: "Éducation islamique", name_en: "Islamic Education", sort_order: 9 },
  { id: 10, slug: "civic-education", name_fr: "Éducation civique", name_en: "Civic Education", sort_order: 10 },
  { id: 11, slug: "geography", name_fr: "Géographie", name_en: "Geography", sort_order: 11 },
  { id: 12, slug: "history", name_fr: "Histoire", name_en: "History", sort_order: 12 },
  { id: 13, slug: "philosophy", name_fr: "Philosophie", name_en: "Philosophy", sort_order: 13 },
  { id: 14, slug: "optional-language", name_fr: "Langue optionnelle", name_en: "Optional Language", sort_order: 14 },
];

/** `grade_sections` of the dev project. */
const GRADE_SECTIONS: Record<string, string[]> = {
  sophomore: ["sciences", "lettres", "eco_services", "tech_info", "sport"],
  junior: ["lettres", "maths", "sciences_exp", "eco_gestion", "sciences_tech", "sciences_info", "sport"],
  baccalaureate: ["lettres", "maths", "sciences_exp", "eco_gestion", "sciences_tech", "sciences_info", "sport"],
};
const GRADE_IDS: Record<string, number> = { sophomore: 5, junior: 6, baccalaureate: 7 };

// -- The migration's rows --------------------------------------------------------------------------

type Plan = Record<string, Record<string, string[]>>; // grade -> section -> subjects

function readPlan(): Plan {
  const sql = readFileSync(join(process.cwd(), "supabase/migrations/20261125000100_curriculum_by_section.sql"), "utf8");
  const plan: Plan = {};
  for (const match of sql.matchAll(/\(\s*'([a-z-]+)',\s*'([a-z_]+)',\s*array\[([^\]]*)\]\s*\)/g)) {
    const [, grade, section, list] = match;
    const subjects = [...list.matchAll(/'([a-z-]+)'/g)].map((m) => m[1]);
    (plan[grade] ??= {})[section] = subjects;
  }
  return plan;
}
const PLAN = readPlan();

// -- What the Ministry's tables say, by subject: which sections teach it ---------------------------

const ALL_2 = ["sciences", "lettres", "eco_services", "tech_info"];
const SIX = ["lettres", "maths", "sciences_exp", "eco_gestion", "sciences_tech", "sciences_info"];
const OFFICIAL: Record<string, Record<string, string[]>> = {
  // 2ème année [G1]. (Économie and Gestion, taught in Économie et services, are not in the taxonomy.)
  sophomore: {
    arabic: ALL_2,
    french: ALL_2,
    english: ALL_2,
    math: ALL_2,
    geography: ALL_2,
    history: ALL_2,
    "islamic-education": ALL_2,
    "civic-education": ALL_2,
    physics: ["sciences", "tech_info"],
    science: ["sciences", "lettres"],
    technology: ["sciences", "tech_info"],
    "computer-science": ["eco_services", "tech_info"],
  },
  // 3ème année [G2].
  junior: {
    arabic: SIX,
    french: SIX,
    english: SIX,
    geography: SIX,
    history: SIX,
    philosophy: SIX,
    "computer-science": SIX,
    "optional-language": SIX,
    math: ["maths", "sciences_exp", "sciences_tech", "sciences_info", "eco_gestion"],
    physics: ["maths", "sciences_exp", "sciences_tech", "sciences_info"],
    science: ["maths", "sciences_exp"],
    technology: ["sciences_tech"],
    "islamic-education": ["lettres", "maths", "sciences_exp"],
    "civic-education": ["lettres"],
  },
  // 4ème année / Bac [G2] confirmed by [B6]; Sport from [B6]; no Islamic or Civic Education.
  baccalaureate: {
    arabic: [...SIX, "sport"],
    french: [...SIX, "sport"],
    english: [...SIX, "sport"],
    philosophy: [...SIX, "sport"],
    "computer-science": SIX,
    "optional-language": SIX,
    math: ["maths", "sciences_exp", "sciences_tech", "sciences_info", "eco_gestion", "sport"],
    physics: ["maths", "sciences_exp", "sciences_tech", "sciences_info", "sport"],
    science: ["maths", "sciences_exp"],
    technology: ["sciences_tech"],
    history: ["lettres", "eco_gestion"],
    geography: ["lettres", "eco_gestion"],
  },
};

const sectionsBySubject = (grade: string): Record<string, string[]> => {
  const out: Record<string, string[]> = {};
  for (const [section, subjects] of Object.entries(PLAN[grade] ?? {})) for (const slug of subjects) (out[slug] ??= []).push(section);
  return out;
};
const sorted = (values: string[]) => [...values].sort();

describe("the curriculum-by-section migration", () => {
  it("covers exactly the grades that have tracks, and only sections the grade has in the taxonomy", () => {
    expect(Object.keys(PLAN).sort()).toEqual(["baccalaureate", "junior", "sophomore"]);
    for (const [grade, sections] of Object.entries(PLAN)) {
      for (const section of Object.keys(sections)) {
        expect(GRADE_SECTIONS[grade], `${grade}/${section}`).toContain(section);
      }
    }
  });

  it("uses only subjects of the 14-subject taxonomy, each once per section", () => {
    const known = new Set(SUBJECTS.map((s) => s.slug));
    for (const [grade, sections] of Object.entries(PLAN)) {
      for (const [section, subjects] of Object.entries(sections)) {
        for (const slug of subjects) expect(known.has(slug), `${grade}/${section}/${slug}`).toBe(true);
        expect(new Set(subjects).size, `${grade}/${section}`).toBe(subjects.length);
      }
    }
  });

  it("matches the Ministry's tables, subject by subject, in every grade", () => {
    for (const grade of ["sophomore", "junior", "baccalaureate"]) {
      const actual = sectionsBySubject(grade);
      expect(Object.keys(actual).sort(), `${grade}: subjects`).toEqual(Object.keys(OFFICIAL[grade]).sort());
      for (const [slug, sections] of Object.entries(OFFICIAL[grade])) {
        expect(sorted(actual[slug]), `${grade}/${slug}`).toEqual(sorted(sections));
      }
    }
  });

  it("assigns nothing to every section: no subject list is the whole taxonomy, no row is grade-wide", () => {
    for (const [grade, sections] of Object.entries(PLAN)) {
      for (const [section, subjects] of Object.entries(sections)) {
        expect(subjects.length, `${grade}/${section}`).toBeLessThan(SUBJECTS.length);
      }
    }
    // Technology and life sciences are not "everywhere": they belong to the sections that study them.
    const bac = sectionsBySubject("baccalaureate");
    expect(bac.technology).toEqual(["sciences_tech"]);
    expect(bac.science.length).toBeLessThan(Object.keys(PLAN.baccalaureate).length);
  });

  it("never lists Islamic Education in the Baccalaureate (nor civic education)", () => {
    for (const [section, subjects] of Object.entries(PLAN.baccalaureate)) {
      expect(subjects, section).not.toContain("islamic-education");
      expect(subjects, section).not.toContain("civic-education");
    }
  });

  it("has the row counts docs/sections.md states: 40 + 64 + 58 = 162", () => {
    const count = (grade: string) => Object.values(PLAN[grade]).reduce((total, subjects) => total + subjects.length, 0);
    expect([count("sophomore"), count("junior"), count("baccalaureate")]).toEqual([40, 64, 58]);
  });

  it("gives the Sport section no subjects before the Bac (no source), instead of a guess", () => {
    expect(PLAN.sophomore.sport).toBeUndefined();
    expect(PLAN.junior.sport).toBeUndefined();
    expect(PLAN.baccalaureate.sport).toEqual(["arabic", "french", "english", "math", "physics", "philosophy"]);
  });
});

// -- The real taxonomy and rows through the real loaders -----------------------------------------------

type Result = { data: unknown; error: { message: string } | null };

function fakeQuery(result: Result) {
  const builder: Record<string, unknown> = {};
  for (const method of ["select", "eq", "in", "order", "limit", "maybeSingle"]) builder[method] = () => builder;
  builder.then = (resolve: (value: unknown) => unknown, reject: (reason: unknown) => unknown) => Promise.resolve(result).then(resolve, reject);
  return builder;
}

const sectionRow = (code: string) => SECTIONS.find((s) => s.code === code)!;
const subjectRow = (slug: string) => SUBJECTS.find((s) => s.slug === slug)!;

describe("the Baccalauréat as a student meets it (real taxonomy, migration rows)", () => {
  const original = { ...process.env };
  let tables: Record<string, Result>;

  beforeEach(() => {
    process.env.NEXT_PUBLIC_SUPABASE_URL = "https://abcdefgh.supabase.co";
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = "sb_publishable_0123456789abcdef";
    tables = {
      grades: {
        data: {
          id: GRADE_IDS.baccalaureate,
          slug: "baccalaureate",
          code: "4s",
          name_fr: "4ème année secondaire (Bac)",
          name_en: "Baccalaureate",
          cycle: { code: "secondaire", name_fr: "Enseignement secondaire", name_en: "High School" },
        },
        error: null,
      },
      grade_sections: { data: GRADE_SECTIONS.baccalaureate.map((code) => ({ section: sectionRow(code) })), error: null },
      curriculum: {
        data: Object.entries(PLAN.baccalaureate).flatMap(([section, subjects]) =>
          subjects.map((slug) => ({
            sort_order: subjectRow(slug).sort_order,
            description: null,
            subject_id: subjectRow(slug).id,
            subject: subjectRow(slug),
            section: sectionRow(section),
          })),
        ),
        error: null,
      },
    };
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

  async function loadBac(locale: "fr" | "en" = "fr") {
    const { getGradeCurriculum } = await import("@/lib/catalogue/queries");
    const result = await getGradeCurriculum(locale, "baccalaureate");
    if (!result.ok || !result.data) throw new Error("grade not loaded");
    return result.data;
  }

  it("offers the real sections, with their real names, in both languages", async () => {
    const fr = await loadBac("fr");
    expect(fr.sections.map((s) => s.name)).toEqual([
      "Lettres",
      "Mathématiques",
      "Sciences expérimentales",
      "Économie et Gestion",
      "Sciences techniques",
      "Sciences de l'informatique",
      "Sport",
    ]);
    const en = await loadBac("en");
    expect(en.sections.map((s) => s.name)).toContain("Technical Sciences");
    expect(resolveSection(fr.sections, null)).toEqual({ kind: "choose", unknown: false });
  });

  it("lists the subjects of Sciences techniques, and only those", async () => {
    const { sections, entries } = await loadBac("fr");
    expect(subjectsForSection(entries, sections, "sciences_tech").map((s) => s.name)).toEqual([
      "Arabe",
      "Français",
      "Anglais",
      "Mathématiques",
      "Sciences physiques",
      "Technologie",
      "Informatique",
      "Philosophie",
      "Langue optionnelle",
    ]);
  });

  it("keeps every section's subjects apart: another section's subjects never leak", async () => {
    const { sections, entries } = await loadBac("fr");
    const slugsOf = (code: string) => subjectsForSection(entries, sections, code).map((s) => s.slug);
    expect(slugsOf("maths")).toContain("science");
    expect(slugsOf("sciences_tech")).not.toContain("science");
    expect(slugsOf("sciences_exp")).not.toContain("technology");
    expect(slugsOf("lettres")).not.toContain("math");
    expect(slugsOf("lettres")).not.toContain("physics");
    expect(slugsOf("eco_gestion")).not.toContain("physics");
    expect(slugsOf("sciences_info")).not.toContain("history");
    for (const section of sections) expect(slugsOf(section.code), section.code).not.toContain("islamic-education");
    // Each section's list is exactly what the migration gave it.
    for (const section of sections) {
      const expected = [...(PLAN.baccalaureate[section.code] ?? [])].sort((a, b) => subjectRow(a).sort_order - subjectRow(b).sort_order);
      expect(slugsOf(section.code), section.code).toEqual(expected);
    }
  });

  it("serves a course only in the sections that teach it, and asks for a section first", async () => {
    tables.subjects = { data: subjectRow("technology"), error: null };
    const { getCourse } = await import("@/lib/catalogue/queries");
    const result = await getCourse("fr", "baccalaureate", "technology");
    if (!result.ok || !result.data) throw new Error("course not loaded");
    expect(resolveCourse(result.data, null)).toEqual({ status: "choose_section" });
    expect(resolveCourse(result.data, "sciences_tech")).toMatchObject({ status: "found", scope: { sectionCode: "sciences_tech", sharedCourse: false } });
    for (const other of ["maths", "sciences_exp", "lettres", "eco_gestion", "sciences_info", "sport"]) {
      expect(resolveCourse(result.data, other), other).toEqual({ status: "not_found" });
    }
  });

  it("shows a Sciences techniques physics exam to Sciences techniques only, since no Bac subject is shared", async () => {
    const doc = (id: string, sectionCode: string | null): DocumentSummary => ({
      id,
      title: id,
      gradeName: "Bac",
      subjectName: "Sciences physiques",
      categoryCode: "exams",
      typeCode: "devoir_controle",
      typeName: "Contrôle",
      term: 1,
      fileType: "pdf",
      sectionCode,
      sectionName: sectionCode,
    });
    const documents = [doc("tech-dc1", "sciences_tech"), doc("maths-dc1", "maths"), doc("untagged", null)];
    tables.subjects = { data: subjectRow("physics"), error: null };
    const { getCourse } = await import("@/lib/catalogue/queries");
    const result = await getCourse("fr", "baccalaureate", "physics");
    if (!result.ok || !result.data) throw new Error("course not loaded");
    const scope = resolveCourse(result.data, "sciences_tech");
    if (scope.status !== "found") throw new Error("course not found");
    expect(scope.scope.sharedCourse).toBe(false);
    expect(documentsForScope(documents, scope.scope).map((d) => d.id)).toEqual(["tech-dc1"]);
  });
});
