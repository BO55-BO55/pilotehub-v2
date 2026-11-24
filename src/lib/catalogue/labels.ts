import type { Dictionary } from "@/i18n/dictionary";
import { isCategoryCode, isTerm, type DocumentSummary, type GradeSummary } from "./types";

/** "Cours", "Exercice" for the designed categories; the document type name otherwise. */
export function categoryLabel(t: Dictionary, code: string, typeName: string): string {
  return isCategoryCode(code) ? t.categories[code].one : typeName;
}

/** "2ème trimestre", or null when the document has no trimester. */
export function termLabel(t: Dictionary, term: number | null): string | null {
  return isTerm(term) ? t.exams.terms[term] : null;
}

/** Short exam type for filter chips and badges ("Contrôle"); falls back to the database name. */
export function examTypeLabel(t: Dictionary, code: string, fallbackName = ""): string {
  return t.exams.types[code] ?? (fallbackName || code);
}

/**
 * Figma document row meta line: "9ème année · Mathématiques · Cours".
 * Exams name their type instead of the generic category — "… · Devoir de contrôle · 2ème trimestre" —
 * so a student can tell a contrôle from a synthèse, and the trimester, without opening anything.
 */
export function documentMeta(
  t: Dictionary,
  doc: Pick<DocumentSummary, "gradeName" | "subjectName" | "categoryCode" | "typeName" | "term"> & { sectionName?: string | null },
  options: { place?: boolean } = {},
): string {
  const kind = doc.categoryCode === "exams" && doc.typeName ? doc.typeName : categoryLabel(t, doc.categoryCode, doc.typeName);
  // Inside a course page the grade, section and subject are already in the page header, so the
  // line is just what tells documents apart: "Devoir de contrôle · 2ème trimestre".
  const place = options.place === false ? [] : [doc.gradeName, doc.sectionName, doc.subjectName];
  return [...place, kind, termLabel(t, doc.term)].filter(Boolean).join(" · ");
}

/** Format tag: "PDF", "DOCX", "Lien". */
export function formatLabel(t: Dictionary, fileType: string | null): string {
  if (!fileType) return t.document.formats.file;
  return t.document.formats[fileType] ?? fileType.toUpperCase();
}

/** Label of the document's download-or-open action ("Télécharger le DOCX", "Ouvrir le lien"). */
export function openActionLabel(t: Dictionary, fileType: string | null): string {
  if (fileType === "pdf") return t.document.downloadPdf;
  if (fileType === "link") return t.document.openLink;
  return t.document.downloadFile(formatLabel(t, fileType));
}

/** Helper text under the tags. PDFs can be read in the page; other formats open in a new tab. */
export function openHint(t: Dictionary, fileType: string | null): string {
  if (fileType === "pdf") return t.document.readHintPdf;
  if (fileType === "link") return t.document.opensLink;
  return t.document.opensFile;
}

/** Level card subtitle, derived from its grades: "7ème année – 9ème année", "1ère année – Bac". */
export function gradeRange(grades: GradeSummary[]): string {
  if (grades.length === 0) return "";
  if (grades.length === 1) return grades[0].name;
  return `${grades[0].name} – ${grades[grades.length - 1].name}`;
}
