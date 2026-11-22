import { cn } from "@/lib/utils";

/**
 * Page title on wide screens (lg+), where the mobile top bar — which carries the h1 on
 * phones — is replaced by the desktop header. Overline + Display title + optional lead,
 * after the structure of the v1 desktop draft's page heads.
 */
export function PageHeading({
  overline,
  title,
  lead,
  className,
}: {
  overline?: string;
  title: string;
  lead?: string | null;
  className?: string;
}) {
  return (
    <div className={cn("hidden flex-col gap-2 lg:flex", className)}>
      {overline ? <p className="eyebrow">{overline}</p> : null}
      <h1 className="text-display text-ink-900">{title}</h1>
      {lead ? <p className="max-w-2xl text-body text-ink-600">{lead}</p> : null}
    </div>
  );
}
