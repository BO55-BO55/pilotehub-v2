import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { AssetIcon } from "@/components/ui/asset-icon";
import { Icon } from "@/components/ui/icon";
import { getI18n } from "@/i18n";
import { documentMeta } from "@/lib/catalogue/labels";
import type { DocumentSummary } from "@/lib/catalogue/types";
import { cn } from "@/lib/utils";

/**
 * Figma "Document row": 44 px sky tile with the file icon, Label title, Caption meta line
 * ("9ème année · Mathématiques · Devoir de contrôle · 2ème trimestre"). The design's bookmark
 * button needs an account and is not part of this version; a chevron marks the row as a link
 * instead, like every other list.
 */
export async function DocumentRow({ document, place = true }: { document: DocumentSummary; place?: boolean }) {
  const { t, path } = await getI18n();
  return (
    <Link
      href={path(`/documents/${document.id}`)}
      className="flex h-full items-center gap-3 rounded-card border border-line bg-white p-3.5 transition-colors hover:border-sky-200 hover:bg-sky-50 active:bg-sky-100"
    >
      <span className="flex size-11 shrink-0 items-center justify-center rounded-control bg-sky-100 text-blue-600">
        <AssetIcon name="file-text-24" />
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-[3px]">
        <span className="text-label text-ink-900 [overflow-wrap:anywhere]">{document.title}</span>
        <span className="text-caption text-ink-600">{documentMeta(t, document, { place })}</span>
      </span>
      <Icon icon={ChevronRight} size={22} flipInRtl className="text-ink-400" />
    </Link>
  );
}

/** A list of document rows: one column on phones, two from lg. */
export function DocumentList({
  documents,
  className,
  labelledBy,
  place = true,
}: {
  documents: DocumentSummary[];
  className?: string;
  labelledBy?: string;
  /** False inside a course page, where the grade, section and subject are already on screen. */
  place?: boolean;
}) {
  return (
    <ul aria-labelledby={labelledBy} className={cn("grid gap-3 lg:grid-cols-2", className)}>
      {documents.map((document) => (
        <li key={document.id}>
          <DocumentRow document={document} place={place} />
        </li>
      ))}
    </ul>
  );
}
