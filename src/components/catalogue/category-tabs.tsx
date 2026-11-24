import Link from "next/link";
import { AssetIcon, type AssetIconName } from "@/components/ui/asset-icon";
import { getI18n } from "@/i18n";
import { courseHref } from "@/lib/catalogue/exams";
import { CATEGORY_CODES, type CategoryCode } from "@/lib/catalogue/types";
import { cn } from "@/lib/utils";
import { LinkPending } from "./link-pending";

const ICONS: Record<CategoryCode, AssetIconName> = {
  courses: "book-open-20",
  exercises: "pencil-line-20",
  exams: "clipboard-list-20",
};

/**
 * Figma "Category tabs": a 52 px sky segmented control; the current segment is white with
 * the soft shadow and blue text. Each segment is a link to its own URL (shareable, works
 * without JavaScript), so this is navigation rather than an ARIA tab widget. The current tab is
 * always derived from the URL, never from client state.
 */
export async function CategoryTabs({
  gradeSlug,
  subjectSlug,
  section,
  current,
  counts,
  className,
}: {
  gradeSlug: string;
  subjectSlug: string;
  /** The chosen section, kept in every tab's address (null for grades without sections). */
  section?: string | null;
  current: CategoryCode;
  /** Documents per category (in the chosen section): shown next to the name when above zero. */
  counts?: Partial<Record<CategoryCode, number>>;
  className?: string;
}) {
  const { t, path } = await getI18n();
  return (
    <nav aria-label={t.course.categories} className={className}>
      <ul className="flex h-control gap-1 rounded-field bg-sky-50 p-1">
        {CATEGORY_CODES.map((code) => {
          const active = code === current;
          return (
            <li key={code} className="flex min-w-0 flex-1">
              <Link
                href={path(courseHref(gradeSlug, subjectSlug, { category: code, section }))}
                aria-current={active ? "page" : undefined}
                scroll={false}
                className={cn(
                  "relative flex min-w-0 flex-1 items-center justify-center gap-1.5 rounded-[11px] px-1 text-label transition-colors",
                  active ? "bg-white text-blue-700 shadow-card" : "text-ink-600 hover:bg-white/60 hover:text-ink-900",
                )}
              >
                {/* The icon makes way for the label and its count on the narrowest phones. */}
                <AssetIcon
                  name={ICONS[code]}
                  className={cn("max-[359px]:hidden", active ? "text-blue-600" : undefined)}
                />
                <span className="truncate">{t.categories[code].label}</span>
                {counts?.[code] ? (
                  <span className={cn("text-caption tabular-nums", active ? "text-blue-600" : "text-ink-400")}>
                    {counts[code]}
                  </span>
                ) : null}
                <LinkPending label={t.states.loading} className="absolute end-2 top-2 size-3" />
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
