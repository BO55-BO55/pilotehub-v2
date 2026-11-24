// Display names of the school grades, as the Tunisian system names them.
//
// Keyed by the STABLE grade code (grades.code), never by the English label in the database
// ("Freshman", "Sophomore", "Junior" are not Tunisian terms). Slugs and ids are untouched, so URLs
// and relations keep working; only what students read changes. Unknown codes (a grade an
// administrator adds later) fall back to the database name in the requested language.
//
// Plain .mjs with JSDoc so both the Next.js app and the local uploader (plain Node) can import it.

/** @typedef {"fr" | "en"} NameLocale */

/** @type {Record<string, { fr: string, en: string }>} */
export const GRADE_NAMES = {
  "7b": { fr: "7ème année", en: "7th grade" },
  "8b": { fr: "8ème année", en: "8th grade" },
  "9b": { fr: "9ème année", en: "9th grade" },
  "1s": { fr: "1ère année", en: "1st year" },
  "2s": { fr: "2ème année", en: "2nd year" },
  "3s": { fr: "3ème année", en: "3rd year" },
  "4s": { fr: "Bac", en: "Bac" },
};

/**
 * @param {string | null | undefined} code grades.code ("7b" … "4s")
 * @param {NameLocale} locale
 * @param {{ name_fr?: string | null, name_en?: string | null } | null} [row] database row, for the fallback
 * @returns {string}
 */
export function gradeName(code, locale, row = null) {
  const known = code ? GRADE_NAMES[code] : undefined;
  if (known) return known[locale];
  return (locale === "fr" ? row?.name_fr : row?.name_en) ?? row?.name_en ?? row?.name_fr ?? code ?? "";
}
