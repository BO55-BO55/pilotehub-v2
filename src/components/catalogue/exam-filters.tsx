import type { ReactNode } from "react";
import { ChipLink, ChipRow } from "@/components/ui/chip";
import { getI18n } from "@/i18n";
import { courseHref, type CourseSelection } from "@/lib/catalogue/exams";
import { examTypeLabel } from "@/lib/catalogue/labels";
import { TERMS, type Term } from "@/lib/catalogue/types";

function FilterRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-1.5">
      <p className="eyebrow">{label}</p>
      <ChipRow label={label}>{children}</ChipRow>
    </div>
  );
}

/**
 * Exams are identified by trimester (1er, 2ème, 3ème) and by type (contrôle, synthèse, plus
 * national exams and corrections when the course has them). Each chip is a link to the canonical
 * URL of the filtered list, so the filter survives refresh, sharing and the back button.
 * `typeNames` maps a type code to its database name, used when the dictionary has no short label.
 */
export async function ExamFilters({
  gradeSlug,
  subjectSlug,
  selection,
  typeCodes,
  typeNames,
}: {
  gradeSlug: string;
  subjectSlug: string;
  selection: CourseSelection;
  typeCodes: string[];
  typeNames: Record<string, string>;
}) {
  const { t, path } = await getI18n();
  const href = (patch: { term?: Term | null; type?: string | null }) =>
    path(
      courseHref(gradeSlug, subjectSlug, {
        category: "exams",
        section: selection.section,
        term: patch.term === undefined ? selection.term : patch.term,
        type: patch.type === undefined ? selection.type : patch.type,
      }),
    );
  const pending = t.states.loading;

  return (
    <div role="group" aria-label={t.exams.filters} className="flex flex-col gap-3">
      <FilterRow label={t.exams.termGroup}>
        <ChipLink href={href({ term: null })} selected={selection.term === null} scroll={false} pendingLabel={pending}>
          {t.exams.all}
        </ChipLink>
        {TERMS.map((term) => (
          <ChipLink
            key={term}
            href={href({ term })}
            selected={selection.term === term}
            scroll={false}
            pendingLabel={pending}
            aria-label={t.exams.terms[term]}
          >
            {t.exams.termsShort[term]}
          </ChipLink>
        ))}
      </FilterRow>
      <FilterRow label={t.exams.typeGroup}>
        <ChipLink href={href({ type: null })} selected={selection.type === null} scroll={false} pendingLabel={pending}>
          {t.exams.all}
        </ChipLink>
        {typeCodes.map((code) => (
          <ChipLink
            key={code}
            href={href({ type: code })}
            selected={selection.type === code}
            scroll={false}
            pendingLabel={pending}
          >
            {examTypeLabel(t, code, typeNames[code])}
          </ChipLink>
        ))}
      </FilterRow>
    </div>
  );
}
