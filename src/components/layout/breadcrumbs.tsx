import Link from "next/link";
import { getI18n } from "@/i18n";

/**
 * Figma breadcrumb line ("Middle School › 9th Grade › Math"): Caption, ink/600.
 * Earlier steps are links (paths without a language prefix; it is added here); the last one is
 * the current page.
 */
export async function Breadcrumbs({ items }: { items: Array<{ label: string; href?: string }> }) {
  const { t, path } = await getI18n();
  return (
    <nav aria-label={t.nav.breadcrumb}>
      <ol className="flex flex-wrap items-center gap-x-1 text-caption text-ink-600">
        {items.map((item, index) => {
          const last = index === items.length - 1;
          return (
            <li key={`${item.label}-${index}`} className="inline-flex items-center gap-x-1">
              {item.href && !last ? (
                <Link href={path(item.href)} className="rounded-sm underline-offset-2 hover:text-ink-900 hover:underline">
                  {item.label}
                </Link>
              ) : (
                <span aria-current={last ? "page" : undefined}>{item.label}</span>
              )}
              {last ? null : (
                <span aria-hidden className="rtl:-scale-x-100">
                  ›
                </span>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
