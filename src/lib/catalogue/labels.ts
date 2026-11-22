import type { Dictionary } from "@/i18n";
import { isCategoryCode, type DocumentSummary, type GradeSummary } from "./types";

/** "Exam", "Course"… for the designed categories; the document type name otherwise. */
export function categoryLabel(t: Dictionary, code: string, typeName: string): string {
  return isCategoryCode(code) ? t.categories[code].one : typeName;
}

/** Figma document row meta line: "9th Grade · Math · Exam". */
export function documentMeta(t: Dictionary, doc: Pick<DocumentSummary, "gradeName" | "subjectName" | "categoryCode" | "typeName">): string {
  return [doc.gradeName, doc.subjectName, categoryLabel(t, doc.categoryCode, doc.typeName)].filter(Boolean).join(" · ");
}

/** Format tag: "PDF", "DOCX", "Link". */
export function formatLabel(t: Dictionary, fileType: string | null): string {
  if (!fileType) return t.document.formats.file;
  return t.document.formats[fileType] ?? fileType.toUpperCase();
}

/** Label of the document's main action ("Download PDF" in Figma). */
export function openActionLabel(t: Dictionary, fileType: string | null): string {
  if (fileType === "pdf") return t.document.downloadPdf;
  if (fileType === "link") return t.document.openLink;
  return t.document.downloadFile(formatLabel(t, fileType));
}

/** Helper text under the tags ("Opens the PDF in a new tab…"). */
export function openHint(t: Dictionary, fileType: string | null): string {
  if (fileType === "pdf") return t.document.opensPdf;
  if (fileType === "link") return t.document.opensLink;
  return t.document.opensFile;
}

/** Level card subtitle, derived from its grades: "7th Grade – 9th Grade". */
export function gradeRange(grades: GradeSummary[]): string {
  if (grades.length === 0) return "";
  if (grades.length === 1) return grades[0].name;
  return `${grades[0].name} – ${grades[grades.length - 1].name}`;
}

/** Path of a course page; the Courses tab is the default. */
export function coursePath(gradeSlug: string, subjectSlug: string, category?: string): string {
  const base = `/explorer/${gradeSlug}/${subjectSlug}`;
  return category && category !== "courses" ? `${base}/${category}` : base;
}
