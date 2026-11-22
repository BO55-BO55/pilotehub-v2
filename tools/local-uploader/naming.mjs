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
 * Website path of a course tab (Courses is the default tab), as built by the student site.
 * @param {string} grade
 * @param {string} subject
 * @param {string} category
 * @returns {string}
 */
export function coursePagePath(grade, subject, category) {
  const base = `/explorer/${grade}/${subject}`;
  return category && category !== "courses" ? `${base}/${category}` : base;
}
