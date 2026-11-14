import type { ComponentProps, ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { Icon } from "./icon";

/** 16 px radius card, hairline border, one soft shadow (Figma "Group/Cards"). */
export function Card({ className, ...props }: ComponentProps<"div">) {
  return <div className={cn("rounded-card border border-line bg-white shadow-card", className)} {...props} />;
}

/**
 * Figma "Section head": an overline (11 px, uppercase) optionally followed by an H2 title.
 * e.g. "9TH GRADE" + "Exams to practice".
 */
export function SectionHeader({
  overline,
  title,
  action,
  as: Heading = "h2",
  id,
}: {
  overline: string;
  title?: string;
  action?: ReactNode;
  as?: "h2" | "h3";
  id?: string;
}) {
  return (
    <div className="flex items-end justify-between gap-3">
      <div className="flex flex-col gap-1">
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
 * Figma empty states (Subject — empty, Search — no results, Bibliothèque — empty):
 * 88 px tinted circle with a 36 px icon, H2 title, body text, one button.
 */
export function EmptyState({
  icon,
  title,
  body,
  action,
  className,
}: {
  icon: LucideIcon;
  title: string;
  body?: string;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex flex-col items-center px-6 py-12 text-center", className)}>
      <div className="mb-3 flex size-22 items-center justify-center rounded-pill bg-sky-100 text-blue-600">
        <Icon icon={icon} size={36} />
      </div>
      <h2 className="text-h2 text-ink-900">{title}</h2>
      {body ? <p className="mt-2 max-w-80 text-body text-ink-600">{body}</p> : null}
      {action ? <div className="mt-4">{action}</div> : null}
    </div>
  );
}

/** Figma "Hint": info icon + short guidance on a sky background. */
export function Hint({ icon, children }: { icon: LucideIcon; children: ReactNode }) {
  return (
    <div className="flex items-start gap-3 rounded-card bg-sky-50 p-4 text-body-s text-ink-600">
      <Icon icon={icon} size={22} className="text-blue-600" />
      <p>{children}</p>
    </div>
  );
}

/** Shimmer-free skeleton block (respects reduced motion through globals.css). */
export function Skeleton({ className }: { className?: string }) {
  return <div aria-hidden className={cn("animate-pulse rounded-control bg-sky-50", className)} />;
}
