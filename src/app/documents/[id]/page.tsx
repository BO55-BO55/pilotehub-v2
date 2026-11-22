import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { DocumentPreview } from "@/components/catalogue/document-preview";
import { FileNotice } from "@/components/catalogue/file-notice";
import { LoadFailed } from "@/components/catalogue/load-failed";
import { ShareButton } from "@/components/catalogue/share-button";
import { PageSkeleton } from "@/components/catalogue/skeletons";
import { Breadcrumbs } from "@/components/layout/breadcrumbs";
import { PageShell } from "@/components/layout/page-shell";
import { TopBarPage } from "@/components/layout/top-bar";
import { buttonClasses } from "@/components/ui/button";
import { getDictionary, type Dictionary } from "@/i18n";
import { categoryLabel, coursePath, formatLabel, openActionLabel, openHint } from "@/lib/catalogue/labels";
import { getDocument } from "@/lib/catalogue/queries";
import { isCategoryCode, type DocumentDetail } from "@/lib/catalogue/types";
import { cn, formatBytes } from "@/lib/utils";

type Props = PageProps<"/documents/[id]">;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  const result = await getDocument(id);
  if (!result.ok || !result.data) return { title: "Document" };
  const doc = result.data;
  return {
    title: doc.title,
    description: doc.description ?? `${doc.gradeName} · ${doc.subjectName} · ${doc.typeName}`,
  };
}

/** One document (Figma "Mobile / 05 Document", node 27:799). */
export default function DocumentPage({ params }: Props) {
  return (
    <Suspense fallback={<PageSkeleton rows={2} />}>
      <DocumentContent params={params} />
    </Suspense>
  );
}

async function DocumentContent({ params }: Pick<Props, "params">) {
  const t = getDictionary();
  const { id } = await params;
  const result = await getDocument(id);

  if (!result.ok) {
    return (
      <>
        <TopBarPage title={t.explorer.title} backHref="/explorer" />
        <PageShell bottomSpace="none">
          <LoadFailed failure={result} />
        </PageShell>
      </>
    );
  }
  if (!result.data || result.data.access === "none") notFound();

  const doc = result.data;
  const backHref = coursePath(doc.grade.slug, doc.subject.slug, doc.categoryCode);
  const category = categoryLabel(t, doc.categoryCode, doc.typeName);
  const tags = [doc.gradeName, doc.subjectName, category, formatLabel(t, doc.fileType)].filter(Boolean);

  return (
    <>
      <TopBarPage title={doc.title} backHref={backHref} />
      <PageShell
        bottomSpace="action-bar"
        className="flex flex-col gap-4 lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,25rem)] lg:items-start lg:gap-x-12 lg:gap-y-6"
      >
        <div className="lg:col-span-2">
          <Breadcrumbs
            items={[
              { label: doc.level.name, href: `/explorer?level=${encodeURIComponent(doc.level.code)}` },
              { label: doc.grade.name, href: `/explorer/${doc.grade.slug}` },
              { label: doc.subject.name, href: coursePath(doc.grade.slug, doc.subject.slug) },
              { label: isCategoryCode(doc.categoryCode) ? t.categories[doc.categoryCode].label : category, href: backHref },
            ]}
          />
        </div>

        <DocumentPreview title={doc.title} className="lg:sticky lg:top-[calc(var(--spacing-header)+2rem)] lg:h-[32rem]" />

        <div className="flex flex-col gap-4 lg:gap-5">
          <h1 className="hidden text-h1 text-ink-900 lg:block">{doc.title}</h1>
          <ul aria-label={t.document.details} className="flex flex-wrap gap-2">
            {tags.map((tag, index) => (
              <li key={`${index}-${tag}`} className="rounded-pill bg-sky-100 px-3 py-1.5 text-caption text-blue-700">
                {tag}
              </li>
            ))}
          </ul>
          {doc.description ? <p className="whitespace-pre-line text-body text-ink-900">{doc.description}</p> : null}
          <p className="text-body-s text-ink-600">
            {doc.access === "locked" ? t.document.locked : openHint(t, doc.fileType)}
          </p>
          <Suspense fallback={null}>
            <FileNotice message={t.document.unavailable} />
          </Suspense>
          <Details t={t} doc={doc} />
          <div className="hidden items-center gap-2.5 lg:flex">
            <Actions t={t} doc={doc} />
          </div>
        </div>
      </PageShell>

      {/* Figma "Action bar": fixed to the bottom of phone and tablet screens. */}
      <div className="safe-bottom fixed inset-x-0 bottom-0 z-40 bg-white shadow-nav lg:hidden">
        <div className="mx-auto flex w-full items-center gap-2.5 px-4 py-3 md:max-w-2xl md:px-6">
          <Actions t={t} doc={doc} />
        </div>
      </div>
    </>
  );
}

/** Primary "Download PDF" link (opens in a new tab) + share. Bookmarking needs an account. */
function Actions({ t, doc }: { t: Dictionary; doc: DocumentDetail }) {
  const label = openActionLabel(t, doc.fileType);
  const available = doc.access === "full" || doc.access === "preview";
  return (
    <>
      {available ? (
        <a
          href={`/documents/${doc.id}/open`}
          target="_blank"
          rel="noopener"
          className={buttonClasses({ variant: "primary", className: "min-w-0 flex-1 lg:flex-initial lg:px-10" })}
        >
          {label}
          <span className="sr-only"> {t.document.newTab}</span>
        </a>
      ) : (
        <span
          aria-disabled="true"
          className={buttonClasses({ variant: "primary", className: "min-w-0 flex-1 lg:flex-initial lg:px-10" })}
        >
          {label}
        </span>
      )}
      <ShareButton
        title={doc.title}
        labels={{ share: t.document.share, copied: t.document.copied, copyFailed: t.document.copyFailed }}
      />
    </>
  );
}

/** Extra facts for wide screens (the phone design shows tags only). */
function Details({ t, doc }: { t: Dictionary; doc: DocumentDetail }) {
  const format = [
    formatLabel(t, doc.fileType),
    doc.pageCount ? t.document.pages(doc.pageCount) : null,
    doc.fileSizeBytes ? formatBytes(doc.fileSizeBytes) : null,
  ]
    .filter(Boolean)
    .join(" · ");
  const rows: Array<[string, string | null]> = [
    [t.document.type, doc.typeName],
    [t.document.grade, doc.gradeName],
    [t.document.subject, doc.subjectName],
    [t.document.format, format],
    [t.document.schoolYear, doc.schoolYear ? String(doc.schoolYear) : null],
    [t.document.term, doc.term ? (t.document.terms[doc.term] ?? null) : null],
  ];
  return (
    <dl className={cn("hidden divide-y divide-line border-y border-line lg:block")}>
      {rows
        .filter(([, value]) => value)
        .map(([label, value]) => (
          <div key={label} className="flex items-center justify-between gap-4 py-3">
            <dt className="text-body-s text-ink-600">{label}</dt>
            <dd className="text-end text-label text-ink-900">{value}</dd>
          </div>
        ))}
    </dl>
  );
}
