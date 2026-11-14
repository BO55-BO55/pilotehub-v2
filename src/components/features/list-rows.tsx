import Link from "next/link";
import { ChevronRight } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { Icon } from "@/components/ui/icon";
import { cn } from "@/lib/utils";

/**
 * Figma list cards (Accueil "What to study", "More"; Compte list cards):
 * a hairline-bordered card holding rows separated by hairlines.
 */
export function ListCard({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <ul className={cn("divide-y divide-line overflow-hidden rounded-card border border-line bg-white", className)}>
      {children}
    </ul>
  );
}

/** Row with an optional 44 px tinted icon tile, title, subtitle, trailing value and chevron. */
export function ListRowLink({
  href,
  icon,
  tile = false,
  title,
  subtitle,
  trailing,
}: {
  href: string;
  icon?: LucideIcon;
  tile?: boolean;
  title: string;
  subtitle?: string;
  trailing?: ReactNode;
}) {
  return (
    <li>
      <Link href={href} className="flex min-h-14 items-center gap-3.5 px-4 py-3 hover:bg-sky-50 active:bg-sky-100">
        {icon ? (
          tile ? (
            <span className="flex size-11 shrink-0 items-center justify-center rounded-control bg-sky-100 text-blue-600">
              <Icon icon={icon} size={22} />
            </span>
          ) : (
            <Icon icon={icon} size={22} className="text-ink-600" />
          )
        ) : null}
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="text-label text-ink-900">{title}</span>
          {subtitle ? <span className="text-body-s text-ink-600">{subtitle}</span> : null}
        </span>
        {trailing ? <span className="text-body-s text-ink-600">{trailing}</span> : null}
        <Icon icon={ChevronRight} size={22} flipInRtl className="text-ink-400" />
      </Link>
    </li>
  );
}
