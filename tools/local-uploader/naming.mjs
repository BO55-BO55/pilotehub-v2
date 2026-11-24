// Naming rules of the local uploader, shared by its server and its page (served as a module).
// They follow the library convention of migration 20261121000100_open_catalogue.sql:
//   bucket `documents`, path library/{grade-slug}/{subject-slug}/{category-or-type}/{file name}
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
 * document type code (devoir_synthese…), as the library trigger accepts both.
 * @param {{ grade: string, subject: string, folder: string, fileName: string }} parts
 * @returns {string}
 */
export function libraryPath({ grade, subject, folder, fileName }) {
  return `library/${grade}/${subject}/${folder}/${fileName}`;
}

/**
 * Website path of a course tab (Courses is the default tab), as built by the student site, with its
 * language prefix: every page lives under /fr or /en.
 * @param {string} grade
 * @param {string} subject
 * @param {string} category
 * @param {"fr" | "en"} [locale]
 * @returns {string}
 */
export function coursePagePath(grade, subject, category, locale = "fr") {
  const base = `/${locale}/explorer/${grade}/${subject}`;
  return category && category !== "courses" ? `${base}/${category}` : base;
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
