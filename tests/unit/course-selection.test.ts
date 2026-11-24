import { describe, expect, it } from "vitest";
import {
  courseHref,
  examTypeOptions,
  groupExamsByTerm,
  parseCourseSelection,
  selectDocuments,
  selectionKey,
  type CourseSelection,
} from "@/lib/catalogue/exams";
import { levelHref, selectedLevel } from "@/lib/catalogue/levels";
import { CATEGORY_CODES, TERMS, type DocumentSummary, type Term } from "@/lib/catalogue/types";

/**
 * Regression tests for "switching between courses, exercises and exams sometimes leaves stale
 * content visible". What a course page shows is a pure function of its URL: the same URL always
 * parses to the same selection and the same documents, and every selection has exactly one URL.
 * Nothing (client state, previous selection) can leak from one selection into the next.
 */

const GRADE = "baccalaureate";
const SUBJECT = "physics";

function doc(id: string, categoryCode: string, typeCode: string, term: number | null): DocumentSummary {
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
    sectionCode: null,
    sectionName: null,
  };
}

/** Parses a canonical course path the way the route does: segments after the subject, plus the query. */
function parseHref(href: string): CourseSelection | null {
  const [pathname, query = ""] = href.split("?");
  const segments = pathname.slice(`/explorer/${GRADE}/${SUBJECT}`.length).split("/").filter(Boolean);
  return parseCourseSelection(segments, Object.fromEntries(new URLSearchParams(query)));
}

const documents = [
  doc("course-1", "courses", "course", null),
  doc("course-2", "courses", "summary", null),
  doc("ex-1", "exercises", "exercise_series", null),
  doc("dc-t1", "exams", "devoir_controle", 1),
  doc("ds-t1", "exams", "devoir_synthese", 1),
  doc("dc-t2", "exams", "devoir_controle", 2),
  doc("ds-t3", "exams", "devoir_synthese", 3),
  doc("national", "exams", "national_exam", null),
  doc("correction-t2", "exams", "correction", 2),
];

describe("parsing the URL of a course page", () => {
  it("maps the optional segment to a tab; no segment is the Courses tab", () => {
    expect(parseCourseSelection(undefined)).toEqual({ section: null, category: "courses", term: null, type: null });
    expect(parseCourseSelection([])).toEqual({ section: null, category: "courses", term: null, type: null });
    expect(parseCourseSelection(["courses"])).toEqual({ section: null, category: "courses", term: null, type: null });
    expect(parseCourseSelection(["exercises"])).toEqual({ section: null, category: "exercises", term: null, type: null });
    expect(parseCourseSelection(["exams"])).toEqual({ section: null, category: "exams", term: null, type: null });
  });

  it("is a 404 for unknown tabs and extra segments", () => {
    expect(parseCourseSelection(["videos"])).toBeNull();
    expect(parseCourseSelection(["exams", "extra"])).toBeNull();
    expect(parseCourseSelection(["courses", "exams"])).toBeNull();
    expect(parseCourseSelection(["EXAMS"])).toBeNull();
  });

  it("reads trimester and type only on the Exams tab", () => {
    expect(parseCourseSelection(["exams"], { term: "2", type: "devoir_controle" })).toEqual({
      section: null,
      category: "exams",
      term: 2,
      type: "devoir_controle",
    });
    // A stale link such as /exercises?term=2 shows exercises, never an exam filter.
    expect(parseCourseSelection(["exercises"], { term: "2", type: "devoir_controle" })).toEqual({
      section: null,
      category: "exercises",
      term: null,
      type: null,
    });
    expect(parseCourseSelection([], { term: "1" })).toEqual({ section: null, category: "courses", term: null, type: null });
  });

  it("ignores malformed filter values instead of failing", () => {
    expect(parseCourseSelection(["exams"], { term: "4" })).toMatchObject({ term: null });
    expect(parseCourseSelection(["exams"], { term: "0" })).toMatchObject({ term: null });
    expect(parseCourseSelection(["exams"], { term: "abc" })).toMatchObject({ term: null });
    expect(parseCourseSelection(["exams"], { term: "1.5" })).toMatchObject({ term: null });
    expect(parseCourseSelection(["exams"], { type: "../x" })).toMatchObject({ type: null });
    expect(parseCourseSelection(["exams"], { type: "A".repeat(60) })).toMatchObject({ type: null });
    expect(parseCourseSelection(["exams"], { term: ["3", "1"] })).toMatchObject({ term: 3 });
  });
});

describe("every selection has exactly one URL, and the URL gives the selection back", () => {
  const terms: Array<Term | null> = [null, ...TERMS];
  const types = [null, "devoir_controle", "devoir_synthese", "national_exam", "correction"];

  it("round-trips every tab / trimester / type combination", () => {
    for (const category of CATEGORY_CODES) {
      for (const term of terms) {
        for (const type of types) {
          const href = courseHref(GRADE, SUBJECT, { category, term, type });
          const expected: CourseSelection =
            category === "exams" ? { section: null, category, term, type } : { section: null, category, term: null, type: null };
          expect(parseHref(href), href).toEqual(expected);
        }
      }
    }
  });

  it("gives different selections different URLs and different keys", () => {
    const hrefs = new Set<string>();
    const keys = new Set<string>();
    let count = 0;
    for (const category of CATEGORY_CODES) {
      for (const term of category === "exams" ? terms : [null]) {
        for (const type of category === "exams" ? types : [null]) {
          const selection: CourseSelection = { section: null, category, term, type };
          hrefs.add(courseHref(GRADE, SUBJECT, selection));
          keys.add(selectionKey(selection));
          count += 1;
        }
      }
    }
    expect(hrefs.size).toBe(count);
    expect(keys.size).toBe(count);
  });

  it("builds canonical paths: Courses has no segment, a tab never carries another tab's filters", () => {
    expect(courseHref(GRADE, SUBJECT, { category: "courses" })).toBe("/explorer/baccalaureate/physics");
    expect(courseHref(GRADE, SUBJECT, { category: "exercises" })).toBe("/explorer/baccalaureate/physics/exercises");
    expect(courseHref(GRADE, SUBJECT, { category: "exams" })).toBe("/explorer/baccalaureate/physics/exams");
    expect(courseHref(GRADE, SUBJECT, { category: "exams", term: 2, type: "devoir_controle" })).toBe(
      "/explorer/baccalaureate/physics/exams?term=2&type=devoir_controle",
    );
    // Leaving Exams for another tab drops the exam filters.
    expect(courseHref(GRADE, SUBJECT, { category: "exercises", term: 2, type: "devoir_controle" })).toBe(
      "/explorer/baccalaureate/physics/exercises",
    );
    expect(courseHref(GRADE, SUBJECT, { category: "courses", term: 3 })).toBe("/explorer/baccalaureate/physics");
  });
});

describe("what each selection shows", () => {
  const ids = (selection: CourseSelection) => selectDocuments(documents, selection).map((d) => d.id);

  it("shows only the documents of the selected tab", () => {
    expect(ids({ section: null, category: "courses", term: null, type: null })).toEqual(["course-1", "course-2"]);
    expect(ids({ section: null, category: "exercises", term: null, type: null })).toEqual(["ex-1"]);
    expect(ids({ section: null, category: "exams", term: null, type: null })).toEqual([
      "dc-t1",
      "ds-t1",
      "dc-t2",
      "ds-t3",
      "national",
      "correction-t2",
    ]);
  });

  it("filters exams by trimester, by type, or both", () => {
    expect(ids({ section: null, category: "exams", term: 1, type: null })).toEqual(["dc-t1", "ds-t1"]);
    expect(ids({ section: null, category: "exams", term: null, type: "devoir_controle" })).toEqual(["dc-t1", "dc-t2"]);
    expect(ids({ section: null, category: "exams", term: 2, type: "devoir_controle" })).toEqual(["dc-t2"]);
    expect(ids({ section: null, category: "exams", term: 3, type: "devoir_controle" })).toEqual([]);
    expect(ids({ section: null, category: "exams", term: null, type: "unknown_type" })).toEqual([]);
  });

  it("is independent of earlier selections: switching back and forth always gives the same result", () => {
    const sequence: CourseSelection[] = [
      { section: null, category: "exams", term: 2, type: null },
      { section: null, category: "courses", term: null, type: null },
      { section: null, category: "exercises", term: null, type: null },
      { section: null, category: "exams", term: null, type: null },
      { section: null, category: "exams", term: 2, type: null },
      { section: null, category: "courses", term: null, type: null },
    ];
    const first = new Map<string, string[]>();
    for (const selection of sequence) {
      const key = selectionKey(selection);
      const shown = ids(selection);
      if (first.has(key)) expect(shown).toEqual(first.get(key));
      else first.set(key, shown);
      // Nothing from another tab ever appears.
      for (const id of shown) {
        const found = documents.find((d) => d.id === id);
        expect(found?.categoryCode).toBe(selection.category);
      }
    }
  });

  it("does not mutate the documents it is given", () => {
    const copy = JSON.stringify(documents);
    ids({ section: null, category: "exams", term: 1, type: null });
    groupExamsByTerm(documents.filter((d) => d.categoryCode === "exams"));
    expect(JSON.stringify(documents)).toBe(copy);
  });
});

describe("exam organisation", () => {
  const exams = documents.filter((d) => d.categoryCode === "exams");

  it("groups exams by trimester (1, 2, 3, then none) and orders types inside a group", () => {
    const groups = groupExamsByTerm([...exams].reverse());
    expect(groups.map((g) => g.term)).toEqual([1, 2, 3, null]);
    expect(groups[0].documents.map((d) => d.id)).toEqual(["dc-t1", "ds-t1"]); // contrôle before synthèse
    expect(groups[1].documents.map((d) => d.id)).toEqual(["dc-t2", "correction-t2"]);
    expect(groups[3].documents.map((d) => d.id)).toEqual(["national"]);
  });

  it("omits empty groups", () => {
    expect(groupExamsByTerm(exams.filter((d) => d.term === 2)).map((g) => g.term)).toEqual([2]);
    expect(groupExamsByTerm([])).toEqual([]);
  });

  it("offers contrôle and synthèse always, other exam types only when the course has them", () => {
    expect(examTypeOptions([])).toEqual(["devoir_controle", "devoir_synthese"]);
    expect(examTypeOptions(exams)).toEqual(["devoir_controle", "devoir_synthese", "national_exam", "correction"]);
    expect(examTypeOptions(exams.filter((d) => d.typeCode === "correction"))).toEqual([
      "devoir_controle",
      "devoir_synthese",
      "correction",
    ]);
    expect(examTypeOptions(documents.filter((d) => d.categoryCode !== "exams"))).toEqual([
      "devoir_controle",
      "devoir_synthese",
    ]);
  });
});

describe("the Explorer's level is part of the URL too", () => {
  const levels = [{ code: "base" }, { code: "secondaire" }];

  it("selects the level named in the query, else the first", () => {
    expect(selectedLevel(levels, undefined)?.code).toBe("base");
    expect(selectedLevel(levels, "secondaire")?.code).toBe("secondaire");
    expect(selectedLevel(levels, ["secondaire", "base"])?.code).toBe("secondaire");
    expect(selectedLevel(levels, "nope")?.code).toBe("base");
    expect(selectedLevel([], "secondaire")).toBeUndefined();
  });

  it("has one canonical URL per level that selects it again", () => {
    expect(levelHref(levels, "base")).toBe("/explorer");
    expect(levelHref(levels, "secondaire")).toBe("/explorer?level=secondaire");
    for (const level of levels) {
      const href = levelHref(levels, level.code);
      const query = new URLSearchParams(href.split("?")[1] ?? "");
      expect(selectedLevel(levels, query.get("level") ?? undefined)?.code).toBe(level.code);
    }
  });
});
