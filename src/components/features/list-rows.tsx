import Link from "next/link";
import { ChevronRight } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { AssetIcon, type AssetIconName } from "@/components/ui/asset-icon";
import { Icon } from "@/components/ui/icon";
import { cn } from "@/lib/utils";

/**
 * Figma list cards (Accueil "What to study", "More"): a hairline-bordered card holding rows
 * separated by hairlines.
 */
export function ListCard({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <ul className={cn("divide-y divide-line overflow-hidden rounded-card border border-line bg-white", className)}>
      {children}
    </ul>
  );
}

/**
 * Row with an optional icon (a 44 px sky tile with a blue icon, or a plain ink icon), title,
 * subtitle, trailing value and chevron. Icons are Lucide or Figma assets (see AssetIcon).
 */
export function ListRowLink({
  href,
  icon,
  asset,
  tile = false,
  title,
  subtitle,
  trailing,
  className,
}: {
  href: string;
  icon?: LucideIcon;
  asset?: AssetIconName;
  tile?: boolean;
  title: string;
  subtitle?: string;
  trailing?: ReactNode;
  className?: string;
}) {
  const glyph = asset ? <AssetIcon name={asset} /> : icon ? <Icon icon={icon} size={22} /> : null;
  return (
    <li className={className}>
      <Link
        href={href}
        className={cn(
          "flex h-full items-center gap-3.5 px-4 hover:bg-sky-50 active:bg-sky-100",
          tile ? "py-3.5" : "py-4",
        )}
      >
        {glyph ? (
          tile ? (
            <span className="flex size-11 shrink-0 items-center justify-center rounded-control bg-sky-100 text-blue-600">
              {glyph}
            </span>
          ) : (
            <span className="flex shrink-0 text-ink-900">{glyph}</span>
          )
        ) : null}
        <span className="flex min-w-0 flex-1 flex-col gap-px">
          <span className="text-label text-ink-900">{title}</span>
          {subtitle ? <span className="text-body-s text-ink-600">{subtitle}</span> : null}
        </span>
        {trailing ? <span className="text-body-s text-ink-600">{trailing}</span> : null}
        <Icon icon={ChevronRight} size={22} flipInRtl className="text-ink-400" />
      </Link>
    </li>
  );
}
