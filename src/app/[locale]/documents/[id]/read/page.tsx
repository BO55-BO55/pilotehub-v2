import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ChevronLeft, Download } from "lucide-react";
import { LoadFailed } from "@/components/catalogue/load-failed";
import { PdfReader } from "@/components/catalogue/pdf-reader";
import { TopBarPage } from "@/components/layout/top-bar";
import { buttonClasses } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { Skeleton } from "@/components/ui/surfaces";
import { getI18n } from "@/i18n";
import { localePath } from "@/i18n/paths";
import { getDocument } from "@/lib/catalogue/queries";

type Props = PageProps<"/[locale]/documents/[id]/read">;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale, t } = await getI18n();
  const { id } = await params;
  const result = await getDocument(locale, id);
  return {
    title: result.ok && result.data ? t.reader.pageTitle(result.data.title) : t.nav.explore,
    robots: { index: false },
  };
}

/**
 * The in-site PDF reader. Students read here instead of being sent to a download; "Download"
 * stays one tap away, and if the browser cannot show the file the reader offers the download and
 * the browser's own viewer. The bytes come from `/{locale}/documents/{id}/file` (same origin,
 * access checked by the database), so no storage path or signed URL appears on this page.
 */
export default function ReadPage({ params }: Props) {
  return (
    <Suspense fallback={<ReaderSkeleton />}>
      <ReadContent params={params} />
    </Suspense>
  );
}

function ReaderSkeleton() {
  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-3 px-4 pt-4 md:px-6">
      <Skeleton className="h-11 w-2/3 lg:hidden" />
      <Skeleton className="h-10 w-full" />
      <Skeleton className="h-[60dvh] w-full rounded-card" />
    </div>
  );
}

async function ReadContent({ params }: Pick<Props, "params">) {
  const { locale, t, path } = await getI18n();
  const { id } = await params;
  const result = await getDocument(locale, id);

  if (!result.ok) {
    return (
      <>
        <TopBarPage title={t.explorer.title} backHref="/explorer" />
        <main id="main" tabIndex={-1} className="mx-auto w-full max-w-2xl px-4 outline-none">
          <LoadFailed failure={result} />
        </main>
      </>
    );
  }
  const doc = result.data;
  // Only PDFs the visitor may read have a reader; everything else is a 404 here (the document
  // page explains locked documents and offers the right action for other formats).
  if (!doc || doc.fileType !== "pdf" || (doc.access !== "full" && doc.access !== "preview")) notFound();

  const documentHref = `/documents/${doc.id}`;
  const fileHref = localePath(locale, `${documentHref}/file`);
  const downloadHref = `${localePath(locale, `${documentHref}/open`)}?download=1`;

  const downloadLink = (
    <a
      href={downloadHref}
      aria-label={t.reader.downloadPdf}
      className={buttonClasses({ variant: "tonal", size: "compact", className: "shrink-0" })}
    >
      <Icon icon={Download} size={18} />
      {t.reader.download}
    </a>
  );

  return (
    <>
      <TopBarPage title={doc.title} backHref={documentHref} action={downloadLink} />
      <main
        id="main"
        tabIndex={-1}
        className="mx-auto flex h-[calc(100dvh-var(--spacing-topbar))] w-full max-w-6xl flex-col outline-none lg:h-[calc(100dvh-var(--spacing-header))] lg:px-8 lg:pt-4"
      >
        {/* Desktop title row (phones have the top bar above). */}
        <div className="hidden items-center gap-3 pb-3 lg:flex">
          <Link
            href={path(documentHref)}
            aria-label={t.reader.backToDocument}
            className="inline-flex size-hit items-center justify-center rounded-control text-ink-900 hover:bg-sky-50"
          >
            <Icon icon={ChevronLeft} flipInRtl />
          </Link>
          <h1 className="min-w-0 flex-1 truncate text-h2 text-ink-900">{doc.title}</h1>
          {downloadLink}
        </div>

        <noscript>
          <p className="p-4 text-body text-ink-600">{t.reader.noScript}</p>
        </noscript>

        <PdfReader
          src={fileHref}
          downloadHref={downloadHref}
          openHref={fileHref}
          className="min-h-0 flex-1 lg:overflow-hidden lg:rounded-card lg:border lg:border-line"
          labels={{
            region: t.reader.region(doc.title),
            toolbar: t.reader.toolbar,
            previousPage: t.reader.previousPage,
            nextPage: t.reader.nextPage,
            pageField: t.reader.pageField,
            pageTotal: t.reader.pageTotal,
            pageStatus: t.reader.pageStatus,
            pageLabel: t.reader.pageLabel,
            zoomIn: t.reader.zoomIn,
            zoomOut: t.reader.zoomOut,
            fitWidth: t.reader.fitWidth,
            zoomStatus: t.reader.zoomStatus,
            loading: t.reader.loading,
            errorTitle: t.reader.errorTitle,
            errorBody: t.reader.errorBody,
            keys: t.reader.keys,
            downloadPdf: t.reader.downloadPdf,
            openInTab: t.reader.openInTab,
          }}
        />
      </main>
    </>
  );
}
