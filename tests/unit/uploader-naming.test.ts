import { describe, expect, it } from "vitest";
import {
  coursePagePath,
  libraryPath,
  storageFileName,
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

  it("builds the library path and the course page path", () => {
    expect(libraryPath({ grade: "9th-grade", subject: "math", folder: "exams", fileName: "Controle math 2.pdf" })).toBe(
      "library/9th-grade/math/exams/Controle math 2.pdf",
    );
    expect(coursePagePath("9th-grade", "math", "courses")).toBe("/explorer/9th-grade/math");
    expect(coursePagePath("9th-grade", "math", "exams")).toBe("/explorer/9th-grade/math/exams");
  });
});
