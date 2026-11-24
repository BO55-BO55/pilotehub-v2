import Link from "next/link";
import { getI18n } from "@/i18n";

/**
 * The section a student chose, shown under the page heading with a way to change it: "Section:
 * Mathématiques · Changer de section". Used on the grade page and every course page, so the scope of
 * what is listed is always visible. `changeHref` has no language prefix (it is added here).
 */
export async function SectionContext({ name, changeHref }: { name: string; changeHref: string }) {
  const { t, path } = await getI18n();
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
      <p className="flex items-center gap-2">
        <span className="eyebrow">{t.course.section}</span>
        <span className="inline-flex h-8 items-center rounded-pill bg-sky-100 px-3 text-label text-blue-700">{name}</span>
      </p>
      <Link
        href={path(changeHref)}
        className="inline-flex min-h-11 items-center rounded-control text-label text-blue-700 underline-offset-2 hover:underline"
      >
        {t.course.changeSection}
      </Link>
    </div>
  );
}
