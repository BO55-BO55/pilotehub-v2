import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { BookOpen, Download } from "lucide-react";
import { DocumentPreview } from "@/components/catalogue/document-preview";
import { FileNotice } from "@/components/catalogue/file-notice";
import { LoadFailed } from "@/components/catalogue/load-failed";
import { ShareButton } from "@/components/catalogue/share-button";
import { PageSkeleton } from "@/components/catalogue/skeletons";
import { Breadcrumbs } from "@/components/layout/breadcrumbs";
import { PageShell } from "@/components/layout/page-shell";
import { TopBarPage } from "@/components/layout/top-bar";
import { buttonClasses } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { getI18n } from "@/i18n";
import type { Dictionary } from "@/i18n/dictionary";
import type { EnabledLocale } from "@/i18n/config";
import { localePath } from "@/i18n/paths";
import { courseHref } from "@/lib/catalogue/exams";
import { categoryLabel, formatLabel, openActionLabel, openHint, termLabel } from "@/lib/catalogue/labels";
import { getDocument } from "@/lib/catalogue/queries";
import { gradeHref } from "@/lib/catalogue/sections";
import { isCategoryCode, type DocumentDetail } from "@/lib/catalogue/types";
import { cn, formatBytes } from "@/lib/utils";

type Props = PageProps<"/[locale]/documents/[id]">;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale, t } = await getI18n();
  const { id } = await params;
  const result = await getDocument(locale, id);
  if (!result.ok || !result.data) return { title: t.nav.explore };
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
  const { locale, t } = await getI18n();
  const { id } = await params;
  const result = await getDocument(locale, id);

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
  const category = isCategoryCode(doc.categoryCode) ? doc.categoryCode : "courses";
  // A section's document leads back to that section's course; a shared one has no section to name.
  const backHref = courseHref(doc.grade.slug, doc.subject.slug, { category, section: doc.sectionCode });
  const kind = doc.categoryCode === "exams" && doc.typeName ? doc.typeName : categoryLabel(t, doc.categoryCode, doc.typeName);
  const tags = [doc.gradeName, doc.sectionName, doc.subjectName, kind, termLabel(t, doc.term), formatLabel(t, doc.fileType)].filter(
    (tag): tag is string => Boolean(tag),
  );
  const available = doc.access === "full" || doc.access === "preview";
  const isPdf = doc.fileType === "pdf";
  const readHref = localePath(locale, `/documents/${doc.id}/read`);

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
              { label: doc.grade.name, href: gradeHref(doc.grade.slug) },
              ...(doc.sectionCode && doc.sectionName ? [{ label: doc.sectionName, href: gradeHref(doc.grade.slug, doc.sectionCode) }] : []),
              {
                label: doc.subject.name,
                href: courseHref(doc.grade.slug, doc.subject.slug, { category: "courses", section: doc.sectionCode }),
              },
              { label: t.categories[category].label, href: backHref },
              { label: doc.title },
            ]}
          />
        </div>

        <div className="lg:sticky lg:top-[calc(var(--spacing-header)+2rem)]">
          {isPdf && available ? (
            // The preview page is the most natural thing to tap to start reading.
            <Link
              href={readHref}
              aria-label={t.document.previewLink(doc.title)}
              className="block rounded-panel outline-offset-4"
            >
              <DocumentPreview title={doc.title} className="lg:h-[32rem]" />
            </Link>
          ) : (
            <DocumentPreview title={doc.title} className="lg:h-[32rem]" />
          )}
        </div>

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
          <p className="text-body-s text-ink-600">{doc.access === "locked" ? t.document.locked : openHint(t, doc.fileType)}</p>
          <Suspense fallback={null}>
            <FileNotice message={t.document.unavailable} />
          </Suspense>
          <Details t={t} doc={doc} />
          <div className="hidden items-center gap-2.5 lg:flex">
            <Actions t={t} doc={doc} locale={locale} />
          </div>
        </div>
      </PageShell>

      {/* Figma "Action bar": fixed to the bottom of phone and tablet screens. */}
      <div className="safe-bottom fixed inset-x-0 bottom-0 z-40 bg-white shadow-nav lg:hidden">
        <div className="mx-auto flex w-full items-center gap-2.5 px-4 py-3 md:max-w-2xl md:px-6">
          <Actions t={t} doc={doc} locale={locale} />
        </div>
      </div>
    </>
  );
}

/**
 * PDFs: "Read" (in the site) as the primary action, and a clearly labelled "Download".
 * Other formats and links keep the single "open in a new tab" action. Plain <a> for the route
 * handlers (/open): a <Link> would prefetch them and count phantom downloads.
 * Bookmarking needs an account and is not part of this version.
 */
function Actions({ t, doc, locale }: { t: Dictionary; doc: DocumentDetail; locale: EnabledLocale }) {
  const available = doc.access === "full" || doc.access === "preview";
  const open = localePath(locale, `/documents/${doc.id}/open`);
  const primary = buttonClasses({ variant: "primary", className: "min-w-0 flex-1 lg:flex-initial lg:px-8" });

  let main;
  if (!available) {
    main = (
      <span aria-disabled="true" className={primary}>
        {openActionLabel(t, doc.fileType)}
      </span>
    );
  } else if (doc.fileType === "pdf") {
    main = (
      <>
        <Link
          href={localePath(locale, `/documents/${doc.id}/read`)}
          className={buttonClasses({
            variant: "primary",
            // Never squeezed below its label: Reading is the primary action.
            className: "min-w-fit flex-1 whitespace-nowrap lg:flex-initial lg:px-8",
          })}
        >
          <Icon icon={BookOpen} size={20} />
          {t.document.read}
        </Link>
        <a
          href={`${open}?download=1`}
          aria-label={t.document.downloadPdf}
          title={t.document.downloadPdf}
          className={buttonClasses({ variant: "secondary", className: cn("shrink-0 px-4 lg:px-6") })}
        >
          <Icon icon={Download} size={20} />
          {/* Icon only on narrow phones, where the bar has no room for a second label. */}
          <span className="max-[399px]:sr-only">{t.reader.download}</span>
        </a>
      </>
    );
  } else {
    main = (
      <a href={open} target="_blank" rel="noopener" className={primary}>
        {openActionLabel(t, doc.fileType)}
        <span className="sr-only"> {t.document.newTab}</span>
      </a>
    );
  }

  return (
    <>
      {main}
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
    [t.document.term, termLabel(t, doc.term)],
  ];
  return (
    <dl className="hidden divide-y divide-line border-y border-line lg:block">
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
