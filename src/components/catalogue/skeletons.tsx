import type { ReactNode } from "react";
import { Skeleton } from "@/components/ui/surfaces";
import { getI18n } from "@/i18n";
import { cn } from "@/lib/utils";

/** Loading placeholders shaped like the content they stand for. */

async function Loading({ children, className }: { children: ReactNode; className?: string }) {
  const { t } = await getI18n();
  return (
    <div role="status" className={className}>
      <span className="sr-only">{t.states.loading}</span>
      {children}
    </div>
  );
}

export function RowsSkeleton({ count = 3, height = "h-[4.5rem]", className }: { count?: number; height?: string; className?: string }) {
  return (
    <Loading className={cn("grid gap-3 lg:grid-cols-2", className)}>
      {Array.from({ length: count }, (_, i) => (
        <Skeleton key={i} className={cn("rounded-card", height)} />
      ))}
    </Loading>
  );
}

export function TilesSkeleton({ count = 12 }: { count?: number }) {
  return (
    <Loading className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-4">
      {Array.from({ length: count }, (_, i) => (
        <Skeleton key={i} className="h-16 rounded-field" />
      ))}
    </Loading>
  );
}

/** Generic page placeholder: top-bar height, a heading line and a few rows. */
export function PageSkeleton({ rows = 3 }: { rows?: number }) {
  return (
    <Loading className="mx-auto flex w-full flex-col gap-4 px-4 pt-4 md:max-w-2xl md:px-6 lg:max-w-6xl lg:px-8 lg:pt-8">
      <Skeleton className="h-11 w-2/3 lg:hidden" />
      <Skeleton className="h-4 w-1/2" />
      <Skeleton className="hidden h-10 w-1/3 lg:block" />
      <div className="grid gap-3 lg:grid-cols-2">
        {Array.from({ length: rows }, (_, i) => (
          <Skeleton key={i} className="h-[4.5rem] rounded-card" />
        ))}
      </div>
    </Loading>
  );
}
