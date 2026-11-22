import Link from "next/link";
import { AssetIcon, type AssetIconName } from "@/components/ui/asset-icon";
import { getDictionary } from "@/i18n";
import { coursePath } from "@/lib/catalogue/labels";
import { CATEGORY_CODES, type CategoryCode } from "@/lib/catalogue/types";
import { cn } from "@/lib/utils";

const ICONS: Record<CategoryCode, AssetIconName> = {
  courses: "book-open-20",
  exercises: "pencil-line-20",
  exams: "clipboard-list-20",
};

/**
 * Figma "Category tabs": a 52 px sky segmented control; the current segment is white with
 * the soft shadow and blue text. Each segment is a link to its own URL (shareable, works
 * without JavaScript), so this is navigation rather than an ARIA tab widget.
 */
export function CategoryTabs({
  gradeSlug,
  subjectSlug,
  current,
  className,
}: {
  gradeSlug: string;
  subjectSlug: string;
  current: CategoryCode;
  className?: string;
}) {
  const t = getDictionary();
  return (
    <nav aria-label={t.course.categories} className={className}>
      <ul className="flex h-control gap-1 rounded-field bg-sky-50 p-1">
        {CATEGORY_CODES.map((code) => {
          const active = code === current;
          return (
            <li key={code} className="flex min-w-0 flex-1">
              <Link
                href={coursePath(gradeSlug, subjectSlug, code)}
                aria-current={active ? "page" : undefined}
                scroll={false}
                className={cn(
                  "flex min-w-0 flex-1 items-center justify-center gap-1.5 rounded-[11px] px-1 text-label transition-colors",
                  active ? "bg-white text-blue-700 shadow-card" : "text-ink-600 hover:bg-white/60 hover:text-ink-900",
                )}
              >
                <AssetIcon name={ICONS[code]} className={active ? "text-blue-600" : undefined} />
                <span className="truncate">{t.categories[code].label}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
