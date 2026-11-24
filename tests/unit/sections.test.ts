import { describe, expect, it } from "vitest";
import { courseHref, groupExamsByTerm, parseCourseSelection, selectDocuments, selectionKey, type CourseSelection } from "@/lib/catalogue/exams";
import {
  documentCountsBySubject,
  documentsForScope,
  gradeHref,
  parseSectionParam,
  resolveCourse,
  resolveSection,
  subjectsForSection,
  withSection,
} from "@/lib/catalogue/sections";
import { CATEGORY_CODES, TERMS, type Course, type CurriculumEntry, type DocumentSummary, type Section, type Term } from "@/lib/catalogue/types";

/**
 * School sections (tracks). The grade, the section and the course are all in the URL; what a student
 * sees is decided by pure functions, so these tests pin the rules: section selection, URL
 * persistence, subject filtering, and above all that one section's exams never show up in another's.
 * Section codes and names are the ones of the real `sections` table; which subjects belong to which
 * section below is test data, not curriculum.
 */

const MATHS: Section = { code: "maths", name: "Mathématiques" };
const EXP: Section = { code: "sciences_exp", name: "Sciences expérimentales" };
const TECH: Section = { code: "sciences_tech", name: "Sciences techniques" };
const SECTIONS = [MATHS, EXP, TECH];

const subject = (slug: string) => ({ slug, name: slug });
const entry = (slug: string, sectionCode: string | null, sortOrder: number, description: string | null = null): CurriculumEntry => ({
  subject: subject(slug),
  sectionCode,
  sortOrder,
  description,
});

/** A grade with sections: Arabic is shared; physics is shared AND has its own row in two sections. */
const ENTRIES: CurriculumEntry[] = [
  entry("arabic", null, 1),
  entry("physics", null, 2, "Physique commune"),
  entry("math", "maths", 3),
  entry("math", "sciences_exp", 3),
  entry("physics", "sciences_exp", 4, "Physique SE"),
  entry("technology", "sciences_tech", 5),
  entry("math", "sciences_tech", 6),
];

const slugs = (subjects: Array<{ slug: string }>) => subjects.map((s) => s.slug);

describe("choosing a section", () => {
  it("asks for one only in a grade that has sections", () => {
    expect(resolveSection([], null)).toEqual({ kind: "none" });
    expect(resolveSection([], "maths")).toEqual({ kind: "none" });
    expect(resolveSection(SECTIONS, null)).toEqual({ kind: "choose", unknown: false });
  });

  it("selects a section the grade offers and refuses one it does not", () => {
    expect(resolveSection(SECTIONS, "sciences_exp")).toEqual({ kind: "selected", section: EXP });
    expect(resolveSection(SECTIONS, "eco_gestion")).toEqual({ kind: "choose", unknown: true });
  });

  it("reads the section from the query string and ignores anything malformed", () => {
    expect(parseSectionParam({ section: "sciences_exp" })).toBe("sciences_exp");
    expect(parseSectionParam({ section: ["maths", "sciences_exp"] })).toBe("maths");
    expect(parseSectionParam({})).toBeNull();
    expect(parseSectionParam({ section: "" })).toBeNull();
    expect(parseSectionParam({ section: "../etc" })).toBeNull();
    expect(parseSectionParam({ section: "Maths" })).toBeNull();
    expect(parseSectionParam({ section: "a".repeat(41) })).toBeNull();
  });
});

describe("the section stays in the URL", () => {
  it("puts ?section= first in any address and replaces an existing one", () => {
    expect(gradeHref("baccalaureate")).toBe("/explorer/baccalaureate");
    expect(gradeHref("baccalaureate", "maths")).toBe("/explorer/baccalaureate?section=maths");
    expect(withSection("/explorer/g/s/exams?term=2", "maths")).toBe("/explorer/g/s/exams?section=maths&term=2");
    expect(withSection("/explorer/g/s?section=old&x=1", "maths")).toBe("/explorer/g/s?section=maths&x=1");
    expect(withSection("/explorer/g", null)).toBe("/explorer/g");
  });

  it("round-trips every section / tab / trimester / type combination through the URL", () => {
    const terms: Array<Term | null> = [null, ...TERMS];
    const types = [null, "devoir_controle", "devoir_synthese", "national_exam", "correction"];
    for (const section of [null, "maths", "sciences_exp", "sciences_tech"]) {
      for (const category of CATEGORY_CODES) {
        for (const term of terms) {
          for (const type of types) {
            const href = courseHref("baccalaureate", "physics", { category, section, term, type });
            const [pathname, query = ""] = href.split("?");
            const segments = pathname.slice("/explorer/baccalaureate/physics".length).split("/").filter(Boolean);
            const parsed = parseCourseSelection(segments, Object.fromEntries(new URLSearchParams(query)));
            const expected: CourseSelection =
              category === "exams" ? { section, category, term, type } : { section, category, term: null, type: null };
            expect(parsed, href).toEqual(expected);
          }
        }
      }
    }
  });

  it("gives every section its own address and its own selection key", () => {
    const hrefs = SECTIONS.map((s) => courseHref("baccalaureate", "physics", { category: "exams", section: s.code, term: 2 }));
    expect(new Set(hrefs).size).toBe(SECTIONS.length);
    const keys = SECTIONS.map((s) => selectionKey({ section: s.code, category: "exams", term: 2, type: null }));
    expect(new Set(keys).size).toBe(SECTIONS.length);
    expect(hrefs[0]).toBe("/explorer/baccalaureate/physics/exams?section=maths&term=2");
  });

  it("keeps the section on every tab and on the courses tab, which has no path segment", () => {
    expect(courseHref("baccalaureate", "math", { category: "courses", section: "maths" })).toBe("/explorer/baccalaureate/math?section=maths");
    expect(courseHref("baccalaureate", "math", { category: "exercises", section: "maths" })).toBe("/explorer/baccalaureate/math/exercises?section=maths");
    // A grade without sections never gets the parameter.
    expect(courseHref("9th-grade", "math", { category: "exams", term: 1 })).toBe("/explorer/9th-grade/math/exams?term=1");
  });
});

describe("subjects of a section", () => {
  it("lists a section's own subjects plus the shared ones, never another section's", () => {
    expect(slugs(subjectsForSection(ENTRIES, SECTIONS, "maths"))).toEqual(["arabic", "physics", "math"]);
    expect(slugs(subjectsForSection(ENTRIES, SECTIONS, "sciences_exp"))).toEqual(["arabic", "physics", "math"]);
    expect(slugs(subjectsForSection(ENTRIES, SECTIONS, "sciences_tech"))).toEqual(["arabic", "physics", "technology", "math"]);
    // Technology belongs to one section only.
    expect(slugs(subjectsForSection(ENTRIES, SECTIONS, "maths"))).not.toContain("technology");
    expect(slugs(subjectsForSection(ENTRIES, SECTIONS, "sciences_exp"))).not.toContain("technology");
  });

  it("lists each subject once, in curriculum order", () => {
    const list = slugs(subjectsForSection(ENTRIES, SECTIONS, "sciences_exp"));
    expect(new Set(list).size).toBe(list.length);
    const reversed = slugs(subjectsForSection([...ENTRIES].reverse(), SECTIONS, "sciences_exp"));
    expect(reversed).toEqual(list);
  });

  it("lists nothing until a (known) section is chosen, in a grade with sections", () => {
    expect(subjectsForSection(ENTRIES, SECTIONS, null)).toEqual([]);
    expect(subjectsForSection(ENTRIES, SECTIONS, "eco_gestion")).toEqual([]);
  });

  it("lists every subject of a grade without sections, whatever the URL says", () => {
    const plain = [entry("arabic", null, 1), entry("math", null, 2)];
    expect(slugs(subjectsForSection(plain, [], null))).toEqual(["arabic", "math"]);
    expect(slugs(subjectsForSection(plain, [], "maths"))).toEqual(["arabic", "math"]);
  });
});

function course(variants: Course["variants"], sections: Section[] = SECTIONS): Pick<Course, "sections" | "variants"> {
  return { sections, variants };
}

describe("a course in a section", () => {
  it("needs a section in a grade that has them: none or an unknown one means 'choose'", () => {
    const math = course([{ sectionCode: "maths", description: "d" }]);
    expect(resolveCourse(math, null)).toEqual({ status: "choose_section" });
    expect(resolveCourse(math, "eco_gestion")).toEqual({ status: "choose_section" });
  });

  it("is not found in a section that does not teach the subject", () => {
    const technology = course([{ sectionCode: "sciences_tech", description: null }]);
    expect(resolveCourse(technology, "maths")).toEqual({ status: "not_found" });
    expect(resolveCourse(technology, "sciences_tech")).toMatchObject({ status: "found", section: TECH });
  });

  it("is shared when the subject has a row for all sections, and the section's own row wins for its description", () => {
    const physics = course([
      { sectionCode: null, description: "Physique commune" },
      { sectionCode: "sciences_exp", description: "Physique SE" },
    ]);
    const shared = resolveCourse(physics, "maths");
    expect(shared).toMatchObject({ status: "found", description: "Physique commune", scope: { gradeHasSections: true, sectionCode: "maths", sharedCourse: true } });
    const own = resolveCourse(physics, "sciences_exp");
    expect(own).toMatchObject({ status: "found", description: "Physique SE", scope: { sectionCode: "sciences_exp", sharedCourse: true } });
  });

  it("is not shared when the subject exists only in sections", () => {
    const math = course([{ sectionCode: "maths", description: null }]);
    expect(resolveCourse(math, "maths")).toMatchObject({ status: "found", scope: { sharedCourse: false } });
  });

  it("ignores the section entirely in a grade without sections", () => {
    const plain = course([{ sectionCode: null, description: "Maths" }], []);
    expect(resolveCourse(plain, null)).toMatchObject({ status: "found", section: null, description: "Maths", scope: { gradeHasSections: false } });
    expect(resolveCourse(plain, "maths")).toMatchObject({ status: "found", section: null });
    expect(resolveCourse(course([], []), null)).toEqual({ status: "not_found" });
  });
});

function doc(id: string, sectionCode: string | null, categoryCode = "exams", typeCode = "devoir_controle", term: number | null = 1): DocumentSummary {
  const section = SECTIONS.find((s) => s.code === sectionCode);
  return {
    id,
    title: id,
    gradeName: "Bac",
    subjectName: "Sciences physiques",
    categoryCode,
    typeCode,
    typeName: typeCode,
    term,
    fileType: "pdf",
    sectionCode,
    sectionName: section?.name ?? null,
  };
}

describe("a section's documents never mix with another section's", () => {
  const documents = [
    doc("maths-dc1", "maths", "exams", "devoir_controle", 1),
    doc("maths-ds1", "maths", "exams", "devoir_synthese", 1),
    doc("exp-dc1", "sciences_exp", "exams", "devoir_controle", 1),
    doc("exp-dc2", "sciences_exp", "exams", "devoir_controle", 2),
    doc("tech-dc1", "sciences_tech", "exams", "devoir_controle", 1),
    doc("exp-course", "sciences_exp", "courses", "course", null),
    doc("shared-exam", null, "exams", "devoir_controle", 3),
    doc("shared-course", null, "courses", "course", null),
  ];
  const scopeOf = (sectionCode: string, sharedCourse: boolean) => ({ gradeHasSections: true, sectionCode, sharedCourse });
  const ids = (docs: DocumentSummary[]) => docs.map((d) => d.id);

  it("shows a section's exams without another section's, however grade and subject match", () => {
    const maths = documentsForScope(documents, scopeOf("maths", false));
    expect(ids(maths)).toEqual(["maths-dc1", "maths-ds1"]);
    const exp = documentsForScope(documents, scopeOf("sciences_exp", false));
    expect(ids(exp)).toEqual(["exp-dc1", "exp-dc2", "exp-course"]);
    expect(ids(exp).some((id) => id.startsWith("maths") || id.startsWith("tech"))).toBe(false);
  });

  it("adds shared (untagged) documents only when the course is shared", () => {
    expect(ids(documentsForScope(documents, scopeOf("maths", true)))).toEqual(["maths-dc1", "maths-ds1", "shared-exam", "shared-course"]);
    expect(ids(documentsForScope(documents, scopeOf("maths", false)))).not.toContain("shared-exam");
  });

  it("keeps the exam list and every trimester filter inside the section", () => {
    const scoped = documentsForScope(documents, scopeOf("sciences_exp", false));
    const exams = (selection: Partial<CourseSelection>) =>
      ids(selectDocuments(scoped, { section: "sciences_exp", category: "exams", term: null, type: null, ...selection }));
    expect(exams({})).toEqual(["exp-dc1", "exp-dc2"]);
    expect(exams({ term: 1 })).toEqual(["exp-dc1"]);
    expect(exams({ term: 2 })).toEqual(["exp-dc2"]);
    expect(exams({ term: 3 })).toEqual([]); // the only 3rd-term exam is another section's / shared
    expect(exams({ type: "devoir_synthese" })).toEqual([]); // maths-ds1 is not ours
    expect(ids(groupExamsByTerm(scoped.filter((d) => d.categoryCode === "exams")).flatMap((g) => g.documents))).toEqual(["exp-dc1", "exp-dc2"]);
  });

  it("shows everything in a grade without sections (there is nothing to mix)", () => {
    expect(documentsForScope(documents, { gradeHasSections: false, sectionCode: null, sharedCourse: false })).toBe(documents);
  });

  it("never lets a different section through, whatever the scope", () => {
    for (const section of SECTIONS) {
      for (const shared of [true, false]) {
        const shown = documentsForScope(documents, scopeOf(section.code, shared));
        for (const d of shown) expect(d.sectionCode === null || d.sectionCode === section.code, `${d.id} in ${section.code}`).toBe(true);
      }
    }
  });
});

describe("document counts on the subject tiles", () => {
  const refs = [
    { subjectSlug: "physics", sectionCode: "sciences_exp" },
    { subjectSlug: "physics", sectionCode: "sciences_exp" },
    { subjectSlug: "physics", sectionCode: "maths" },
    { subjectSlug: "physics", sectionCode: null },
    { subjectSlug: "math", sectionCode: "maths" },
    { subjectSlug: "math", sectionCode: null },
  ];

  it("counts a section's own documents, plus shared ones for a shared subject", () => {
    const counts = documentCountsBySubject(refs, ENTRIES, SECTIONS, "sciences_exp");
    expect(counts.get("physics")).toBe(3); // 2 own + 1 shared (physics has a shared row)
    expect(counts.get("math")).toBeUndefined(); // math has no shared row: its untagged document is nobody's
  });

  it("never counts another section's documents", () => {
    expect(documentCountsBySubject(refs, ENTRIES, SECTIONS, "maths").get("physics")).toBe(2); // 1 own + 1 shared
    expect(documentCountsBySubject(refs, ENTRIES, SECTIONS, "sciences_tech").get("physics")).toBe(1); // shared only
  });

  it("counts everything in a grade without sections", () => {
    const counts = documentCountsBySubject(refs, [entry("physics", null, 1)], [], null);
    expect(counts.get("physics")).toBe(4);
    expect(counts.get("math")).toBe(2);
  });
});
