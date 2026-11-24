import { describe, expect, it } from "vitest";
import {
  EXAMS_CATEGORY,
  TERM_NAMES,
  TERM_REQUIRED_TYPES,
  coursePagePath,
  libraryPath,
  parseTerm,
  storageFileName,
  termRequired,
  titleFromFileName,
} from "../../tools/local-uploader/naming.mjs";

describe("local uploader naming", () => {
  it("keeps storage keys within Supabase's ASCII set", () => {
    expect(storageFileName("Controle math 2.pdf")).toBe("Controle math 2.pdf");
    expect(storageFileName("Contrôle_n°2 (série).PDF")).toBe("Controle_n 2 (serie).pdf");
    expect(storageFileName("a/b\\c?.pdf")).toBe("a b c.pdf");
    expect(storageFileName("..hidden.pdf")).toBe("hidden.pdf");
  });

  it("falls back to a dated name when nothing readable is left (e.g. Arabic file names)", () => {
    expect(storageFileName("درس.pdf")).toMatch(/^document \d+\.pdf$/);
  });

  it("derives a readable title like the library trigger, keeping accents and Arabic", () => {
    expect(titleFromFileName("Synthese_math_1.pdf")).toBe("Synthese math 1");
    expect(titleFromFileName("Contrôle_n°2.pdf")).toBe("Contrôle n°2");
    expect(titleFromFileName("درس_الأعداد.pdf")).toBe("درس الأعداد");
  });

  it("builds the library path (unchanged: the trimester is not part of it)", () => {
    expect(libraryPath({ grade: "9th-grade", subject: "math", folder: "exams", fileName: "Controle math 2.pdf" })).toBe(
      "library/9th-grade/math/exams/Controle math 2.pdf",
    );
    expect(libraryPath({ grade: "baccalaureate", subject: "physics", folder: "devoir_synthese", fileName: "DS1.pdf" })).toBe(
      "library/baccalaureate/physics/devoir_synthese/DS1.pdf",
    );
  });

  it("builds the course page path with its language prefix", () => {
    expect(coursePagePath("9th-grade", "math", "courses")).toBe("/fr/explorer/9th-grade/math");
    expect(coursePagePath("9th-grade", "math", "exams")).toBe("/fr/explorer/9th-grade/math/exams");
    expect(coursePagePath("9th-grade", "math", "exams", "en")).toBe("/en/explorer/9th-grade/math/exams");
  });
});

describe("local uploader: exam trimester", () => {
  it("accepts only the trimesters 1, 2 and 3", () => {
    expect(parseTerm("1")).toBe(1);
    expect(parseTerm("2")).toBe(2);
    expect(parseTerm(" 3 ")).toBe(3);
    expect(parseTerm("")).toBeNull();
    expect(parseTerm(undefined)).toBeNull();
    expect(parseTerm("0")).toBeNull();
    expect(parseTerm("4")).toBeNull();
    expect(parseTerm("1.5")).toBeNull();
    expect(parseTerm("un")).toBeNull();
  });

  it("names the trimesters the way students read them", () => {
    expect(TERM_NAMES).toEqual({ 1: "1er trimestre", 2: "2ème trimestre", 3: "3ème trimestre" });
  });

  it("requires a trimester for contrôle and synthèse exams only", () => {
    expect(TERM_REQUIRED_TYPES).toEqual(["devoir_controle", "devoir_synthese"]);
    expect(termRequired(EXAMS_CATEGORY, "devoir_controle")).toBe(true);
    expect(termRequired(EXAMS_CATEGORY, "devoir_synthese")).toBe(true);
    expect(termRequired(EXAMS_CATEGORY, "national_exam")).toBe(false);
    expect(termRequired(EXAMS_CATEGORY, "correction")).toBe(false);
    expect(termRequired(EXAMS_CATEGORY, null)).toBe(false);
    expect(termRequired("courses", "course")).toBe(false);
    expect(termRequired("exercises", "devoir_controle")).toBe(false);
  });
});
