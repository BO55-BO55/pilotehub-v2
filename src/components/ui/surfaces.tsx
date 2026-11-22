import type { ComponentProps, ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { AssetIcon } from "./asset-icon";
import { Icon } from "./icon";

/** 16 px radius card, hairline border, PH/Shadow soft (Figma "Level card"). */
export function Card({ className, ...props }: ComponentProps<"div">) {
  return <div className={cn("rounded-card border border-line bg-white shadow-card", className)} {...props} />;
}

/**
 * Figma "Section head": an overline (11 px, uppercase, blue) optionally followed by an H2 title,
 * 4 px apart. e.g. "9TH GRADE" + "Select Subject".
 */
export function SectionHeader({
  overline,
  title,
  action,
  as: Heading = "h2",
  id,
  className,
}: {
  overline: string;
  title?: string;
  action?: ReactNode;
  as?: "h1" | "h2" | "h3";
  id?: string;
  className?: string;
}) {
  return (
    <div className={cn("flex items-end justify-between gap-3", className)}>
      <div className="flex min-w-0 flex-col gap-1">
        {title ? (
          <>
            <p className="eyebrow">{overline}</p>
            <Heading id={id} className="text-h2 text-ink-900">
              {title}
            </Heading>
          </>
        ) : (
          <Heading id={id} className="eyebrow">
            {overline}
          </Heading>
        )}
      </div>
      {action}
    </div>
  );
}

/**
 * Figma empty states (Subject — empty, Search — no results): 88 px sky circle with a 36 px
 * blue icon, H2 title, body text and one tonal button, 12 px apart.
 */
export function EmptyState({
  icon,
  asset,
  title,
  body,
  action,
  className,
  headingLevel: Heading = "h2",
}: {
  /** A Lucide icon, or `asset` for a Figma-exported 36 px icon. */
  icon?: LucideIcon;
  asset?: "book-open-36" | "search-36";
  title: string;
  body?: string;
  action?: ReactNode;
  className?: string;
  headingLevel?: "h1" | "h2" | "h3";
}) {
  return (
    <div className={cn("flex flex-col items-center gap-3 px-6 py-12 text-center", className)}>
      <div className="flex size-22 items-center justify-center rounded-pill bg-sky-100 text-blue-600">
        {asset ? <AssetIcon name={asset} /> : icon ? <Icon icon={icon} size={36} /> : null}
      </div>
      <Heading className="text-h2 text-ink-900">{title}</Heading>
      {body ? <p className="max-w-80 text-body text-ink-600">{body}</p> : null}
      {action ? <div>{action}</div> : null}
    </div>
  );
}

/** Figma "Hint": blue info icon + short guidance on a sky background. */
export function Hint({ icon, children, className }: { icon: LucideIcon; children: ReactNode; className?: string }) {
  return (
    <div className={cn("flex items-center gap-3 rounded-card bg-sky-50 p-4 text-body-s text-ink-600", className)}>
      <Icon icon={icon} size={22} className="text-blue-600" />
      <p>{children}</p>
    </div>
  );
}

/** Loading placeholder block (the pulse respects reduced motion through globals.css). */
export function Skeleton({ className }: { className?: string }) {
  return <div aria-hidden className={cn("animate-pulse rounded-control bg-sky-50", className)} />;
}
