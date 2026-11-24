// Naming rules of the local uploader, shared by its server and its page (served as a module).
// They follow the library convention of migrations 20261121000100_open_catalogue.sql and
// 20261124000100_library_sections.sql:
//   bucket `documents`, path library/{grade-slug}/{subject-slug}/{category-or-type}/{file name}
//   or, for one section's own material,
//   library/{grade-slug}/{section-code}/{subject-slug}/{category-or-type}/{file name}
// and the title rule of private.parse_library_path (extension dropped, underscores as spaces).

/** Bucket limit (storage migration) and the document_files size check. */
export const MAX_BYTES = 20 * 1024 * 1024;

export const BUCKET = "documents";

/**
 * Storage keys accept a limited ASCII set, so accents are transliterated and other characters
 * become spaces. Always ends in ".pdf" (the trigger publishes known extensions only).
 * @param {string} original
 * @returns {string}
 */
export function storageFileName(original) {
  const base = String(original)
    .replace(/\.pdf$/i, "")
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^A-Za-z0-9 _\-.()]+/g, " ")
    .replace(/\s+/g, " ")
    .replace(/^[\s.]+|[\s.]+$/g, "");
  const safe = base.length >= 2 ? base.slice(0, 120).trim() : `document ${Date.now()}`;
  return `${safe}.pdf`;
}

/**
 * Readable title from the original file name — the trigger's rule, but keeping accents and
 * Arabic letters that Storage keys cannot hold: "Contrôle_n°2.pdf" → "Contrôle n°2".
 * @param {string} original
 * @returns {string}
 */
export function titleFromFileName(original) {
  const title = String(original)
    .replace(/\.[A-Za-z0-9]{1,10}$/, "")
    .replace(/_/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return title.slice(0, 200);
}

/**
 * Object path inside the bucket. `folder` is a category code (courses, exercises, exams) or a
 * document type code (devoir_synthese…), as the library trigger accepts both. `section` is a
 * `sections.code`, given only for a section's own material: the path then has one more segment, and
 * the trigger files the document under that section.
 * @param {{ grade: string, section?: string | null, subject: string, folder: string, fileName: string }} parts
 * @returns {string}
 */
export function libraryPath({ grade, section, subject, folder, fileName }) {
  return section
    ? `library/${grade}/${section}/${subject}/${folder}/${fileName}`
    : `library/${grade}/${subject}/${folder}/${fileName}`;
}

/**
 * Website path of a course tab (Courses is the default tab), as built by the student site, with its
 * language prefix: every page lives under /fr or /en.
 * @param {string} grade
 * @param {string} subject
 * @param {string} category
 * @param {"fr" | "en"} [locale]
 * @param {string | null} [section] a `sections.code`: the section stays in the address (`?section=`)
 * @returns {string}
 */
export function coursePagePath(grade, subject, category, locale = "fr", section = null) {
  const base = `/${locale}/explorer/${grade}/${subject}`;
  const path = category && category !== "courses" ? `${base}/${category}` : base;
  return section ? `${path}?section=${encodeURIComponent(section)}` : path;
}

// Sections ---------------------------------------------------------------------------------------
// A grade "has sections" when its curriculum names at least one. Then material is either one
// section's own (library path with the section) or shared by all sections (the plain path), and the
// subjects offered follow the same rule as the database: a section's own subjects for its material,
// the subjects shared by all sections for shared material.

/** Form value meaning "shared by all sections" (it cannot clash with a section code). */
export const SHARED_SECTION = "*";

/**
 * Which subjects an upload may use.
 * @param {{ subjects: Array<{slug: string}>, sections: Array<{code: string, subjects: Array<{slug: string}>}> }} grade
 *   `subjects` are the subjects with no section (all of them for a grade without sections)
 * @param {string} sectionValue the section form value ("" none chosen, SHARED_SECTION, or a code)
 * @returns {{ ok: true, section: string | null, subjects: Array<{slug: string}> } | { ok: false, reason: "choose_section" | "unknown_section" }}
 */
export function uploadScope(grade, sectionValue) {
  if (grade.sections.length === 0) return { ok: true, section: null, subjects: grade.subjects };
  if (!sectionValue) return { ok: false, reason: "choose_section" };
  if (sectionValue === SHARED_SECTION) return { ok: true, section: null, subjects: grade.subjects };
  const section = grade.sections.find((candidate) => candidate.code === sectionValue);
  return section ? { ok: true, section: section.code, subjects: section.subjects } : { ok: false, reason: "unknown_section" };
}

// Exams: trimester and type ----------------------------------------------------------------------
// The trimester is stored in `documents.term` (1, 2 or 3), which the catalogue already reads; the
// exam type is the document type (devoir_controle, devoir_synthese...). Neither is part of the storage
// path: the uploader sets `term` on the document right after the library trigger creates it.

export const EXAMS_CATEGORY = "exams";

/** Trimester names, as students read them. */
export const TERM_NAMES = { 1: "1er trimestre", 2: "2ème trimestre", 3: "3ème trimestre" };

/** Exam types that belong to one trimester. National exams and corrections need not. */
export const TERM_REQUIRED_TYPES = ["devoir_controle", "devoir_synthese"];

/**
 * @param {unknown} value a form value ("1", "2", "3" or "")
 * @returns {1 | 2 | 3 | null} null when empty or not a valid trimester
 */
export function parseTerm(value) {
  const number = Number(String(value ?? "").trim());
  return number === 1 || number === 2 || number === 3 ? number : null;
}

/**
 * Whether an upload must name its trimester: exams of the two per-trimester types.
 * @param {string} categoryCode
 * @param {string | null | undefined} typeCode the document type that will apply (the category's first type when none is chosen)
 * @returns {boolean}
 */
export function termRequired(categoryCode, typeCode) {
  return categoryCode === EXAMS_CATEGORY && TERM_REQUIRED_TYPES.includes(typeCode ?? "");
}
