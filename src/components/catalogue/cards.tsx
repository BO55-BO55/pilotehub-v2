import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { AssetIcon, SubjectGlyph } from "@/components/ui/asset-icon";
import { Icon } from "@/components/ui/icon";
import { cn } from "@/lib/utils";

/**
 * Catalogue entry points drawn from Figma "Mobile / 01 Accueil", "02 Explorer" and
 * "03 Subjects". Each is a single link: the whole card is the target.
 */

const cardLink =
  "border border-line bg-white transition-colors hover:border-sky-200 hover:bg-sky-50 active:bg-sky-100";

/** Figma "Level card": 96 px, 64 px sky tile with a 28 px book, H3 + Body S, soft shadow. */
export function LevelCard({ href, title, subtitle }: { href: string; title: string; subtitle: string }) {
  return (
    <Link href={href} className={cn("flex h-24 items-center gap-3.5 rounded-card p-4 shadow-card", cardLink)}>
      <span className="flex size-16 shrink-0 items-center justify-center rounded-card bg-sky-100 text-blue-600">
        <AssetIcon name="book-open-28" />
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="text-h3 text-ink-900">{title}</span>
        {subtitle ? <span className="text-body-s text-ink-600">{subtitle}</span> : null}
      </span>
      <Icon icon={ChevronRight} flipInRtl className="text-ink-400" />
    </Link>
  );
}

/** Figma "Grade row": 68 px, H3 title, Body S count, 24 px chevron. */
export function GradeRow({ href, title, subtitle }: { href: string; title: string; subtitle: string }) {
  return (
    <Link href={href} className={cn("flex h-[4.25rem] items-center gap-3 rounded-card px-4", cardLink)}>
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="text-h3 text-ink-900">{title}</span>
        <span className="text-body-s text-ink-600">{subtitle}</span>
      </span>
      <Icon icon={ChevronRight} flipInRtl className="text-ink-400" />
    </Link>
  );
}

/** Figma "Subject tile": 64 px, 40 px sky tile with the subject glyph, Label text. */
export function SubjectTile({ href, slug, name, meta }: { href: string; slug: string; name: string; meta?: string }) {
  return (
    <Link href={href} className={cn("flex h-16 items-center gap-3 rounded-field px-3", cardLink)}>
      <span className="flex size-10 shrink-0 items-center justify-center rounded-control bg-sky-100 text-blue-600">
        <SubjectGlyph slug={slug} />
      </span>
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="text-label text-ink-900">{name}</span>
        {/* Only subjects that have material say so: it shows at a glance where to look. */}
        {meta ? <span className="text-caption text-blue-700">{meta}</span> : null}
      </span>
    </Link>
  );
}
