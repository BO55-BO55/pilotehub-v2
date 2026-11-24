"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type KeyboardEvent } from "react";
import { ChevronLeft, ChevronRight, Download, ExternalLink, Maximize2, Minus, Plus, TriangleAlert } from "lucide-react";
import type { PDFDocumentProxy, RenderTask, TextLayer } from "pdfjs-dist";
import { buttonClasses } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { IconButton } from "@/components/ui/icon-button";
import { cn, fill } from "@/lib/utils";

type PdfJs = typeof import("pdfjs-dist");

export type PdfReaderLabels = {
  region: string;
  toolbar: string;
  previousPage: string;
  nextPage: string;
  pageField: string;
  /** Templates: {total} */
  pageTotal: string;
  /** Templates: {page} {total} */
  pageStatus: string;
  pageLabel: string;
  zoomIn: string;
  zoomOut: string;
  fitWidth: string;
  /** Template: {percent} */
  zoomStatus: string;
  loading: string;
  errorTitle: string;
  errorBody: string;
  keys: string;
  downloadPdf: string;
  openInTab: string;
};

/** Zoom steps, as multiples of "fit to width" (1 = the page fills the reader's width). */
const ZOOMS = [0.5, 0.75, 1, 1.25, 1.5, 2, 3] as const;
const FIT_INDEX = ZOOMS.indexOf(1);
/** Pages are never drawn wider than this at 100 %, so wide screens do not blow a page up. */
const MAX_FIT_WIDTH = 960;
/** Space around the pages inside the scroll area (px, per side). */
const GUTTER_PHONE = 12;
const GUTTER_DESKTOP = 24;

type Size = { width: number; height: number };

/** Critical text-layer styles, also in globals.css: positioned over the canvas, clipped, never painted. */
const TEXT_LAYER_STYLE: CSSProperties = { position: "absolute", inset: 0, overflow: "clip", color: "transparent" };

/**
 * One page: a canvas for the pixels and a transparent text layer on top, so text can be selected,
 * copied and read by screen readers. Only pages near the viewport are drawn (memory stays flat for
 * long documents); the wrapper always has the page's final size, so scrolling never jumps.
 */
function PdfPage({
  pdfjs,
  pdf,
  pageNumber,
  scale,
  size,
  root,
  label,
  onSize,
  register,
}: {
  pdfjs: PdfJs;
  pdf: PDFDocumentProxy;
  pageNumber: number;
  scale: number;
  size: Size;
  root: HTMLElement | null;
  label: string;
  onSize: (pageNumber: number, size: Size) => void;
  register: (pageNumber: number, node: HTMLElement | null) => void;
}) {
  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const textRef = useRef<HTMLDivElement | null>(null);
  const [near, setNear] = useState(pageNumber <= 2);

  const setWrapper = useCallback(
    (node: HTMLDivElement | null) => {
      wrapperRef.current = node;
      register(pageNumber, node);
    },
    [pageNumber, register],
  );

  useEffect(() => {
    const node = wrapperRef.current;
    if (!node || !root || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(([entry]) => setNear(entry.isIntersecting), {
      root,
      rootMargin: "150% 0px",
    });
    observer.observe(node);
    return () => observer.disconnect();
  }, [root]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const text = textRef.current;
    if (!canvas || !text) return;
    if (!near) {
      // Out of range: free the bitmap; the wrapper keeps the page's size.
      canvas.width = 0;
      canvas.height = 0;
      text.replaceChildren();
      return;
    }

    let cancelled = false;
    let renderTask: RenderTask | undefined;
    let textLayer: TextLayer | undefined;

    (async () => {
      const page = await pdf.getPage(pageNumber);
      if (cancelled) return;
      const natural = page.getViewport({ scale: 1 });
      onSize(pageNumber, { width: natural.width, height: natural.height });

      const viewport = page.getViewport({ scale });
      const outputScale = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(viewport.width * outputScale);
      canvas.height = Math.floor(viewport.height * outputScale);
      canvas.style.width = `${Math.floor(viewport.width)}px`;
      canvas.style.height = `${Math.floor(viewport.height)}px`;

      renderTask = page.render({
        canvas,
        viewport,
        transform: outputScale === 1 ? undefined : [outputScale, 0, 0, outputScale, 0, 0],
      });
      await renderTask.promise;
      if (cancelled) return;

      text.replaceChildren();
      pdfjs.setLayerDimensions(text, viewport);
      textLayer = new pdfjs.TextLayer({ textContentSource: page.streamTextContent(), container: text, viewport });
      await textLayer.render();
    })().catch((error: unknown) => {
      // A render cancelled by a zoom change or by leaving the page rejects on purpose; anything else
      // is a real failure of the page's canvas or text layer and must not disappear silently.
      const name = error instanceof Error ? error.name : "";
      if (cancelled || name === "RenderingCancelledException" || name === "AbortException") return;
      console.error(`PDF page ${pageNumber} could not be drawn`, error);
    });

    return () => {
      cancelled = true;
      renderTask?.cancel();
      textLayer?.cancel();
    };
  }, [near, pdf, pdfjs, pageNumber, scale, onSize]);

  const width = Math.floor(size.width * scale);
  const height = Math.floor(size.height * scale);
  return (
    <div
      ref={setWrapper}
      role="group"
      aria-label={label}
      data-page={pageNumber}
      // overflow-hidden: nothing a page draws may ever show outside the page, whatever the stylesheet does.
      className="relative mx-auto shrink-0 overflow-hidden bg-white shadow-card"
      style={
        {
          width,
          height,
          "--scale-factor": scale,
          "--user-unit": 1,
          "--total-scale-factor": "calc(var(--scale-factor) * var(--user-unit))",
          "--scale-round-x": "1px",
          "--scale-round-y": "1px",
        } as CSSProperties
      }
    >
      <canvas ref={canvasRef} aria-hidden className="block" />
      {/*
        The text layer holds one invisible <span> per text run so the text can be selected, copied and
        read by screen readers. Its detailed rules are in globals.css (.textLayer); the three that keep
        it invisible and inside the page are repeated inline so that, even if that stylesheet block were
        ever missing from a build, the page's text could not appear as raw text below the canvas.
      */}
      <div ref={textRef} className="textLayer" style={TEXT_LAYER_STYLE} />
    </div>
  );
}

/**
 * In-site PDF reader (pdf.js). Pages scroll in a focusable region; a toolbar offers page and zoom
 * controls, and the keyboard works inside the region:
 *   ← →  previous / next page (unless the page is zoomed wider than the region: then they scroll)
 *   + −  zoom in / out        0  fit to width        Home End  first / last page
 *   Space, PageUp/PageDown, arrows ↑ ↓  scroll natively.
 * If the document cannot be shown (old browser, blocked worker, damaged or missing file) a fallback
 * panel offers the download and the browser's own viewer. Bytes come from `src`, a same-origin route:
 * no storage path or Supabase address reaches this component.
 */
export function PdfReader({
  src,
  downloadHref,
  openHref,
  labels,
  className,
}: {
  src: string;
  downloadHref: string;
  openHref: string;
  labels: PdfReaderLabels;
  className?: string;
}) {
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const pageNodes = useRef(new Map<number, HTMLElement>());
  const restoreRatio = useRef<number | null>(null);

  const [root, setRoot] = useState<HTMLDivElement | null>(null);
  const [state, setState] = useState<
    { status: "loading" } | { status: "error" } | { status: "ready"; pdfjs: PdfJs; pdf: PDFDocumentProxy }
  >({ status: "loading" });
  const [sizes, setSizes] = useState<Record<number, Size>>({});
  const [zoomIndex, setZoomIndex] = useState(FIT_INDEX);
  const [areaWidth, setAreaWidth] = useState(0);
  const [current, setCurrent] = useState(1);
  const currentRef = useRef(1);
  const [pageText, setPageText] = useState("1");
  const [announcement, setAnnouncement] = useState("");

  const setScroller = useCallback((node: HTMLDivElement | null) => {
    scrollRef.current = node;
    setRoot(node);
  }, []);

  const register = useCallback((pageNumber: number, node: HTMLElement | null) => {
    if (node) pageNodes.current.set(pageNumber, node);
    else pageNodes.current.delete(pageNumber);
  }, []);

  const onSize = useCallback((pageNumber: number, size: Size) => {
    setSizes((previous) => {
      const known = previous[pageNumber];
      if (known && known.width === size.width && known.height === size.height) return previous;
      return { ...previous, [pageNumber]: size };
    });
  }, []);

  // Load pdf.js (a separate chunk, fetched only on this page) and the document.
  useEffect(() => {
    let cancelled = false;
    let task: ReturnType<PdfJs["getDocument"]> | undefined;

    (async () => {
      const pdfjs = await import("pdfjs-dist");
      pdfjs.GlobalWorkerOptions.workerSrc = new URL("pdfjs-dist/build/pdf.worker.min.mjs", import.meta.url).toString();
      task = pdfjs.getDocument({ url: src });
      const pdf = await task.promise;
      if (cancelled) return; // the cleanup below destroys the loading task (and with it the worker)
      const first = await pdf.getPage(1);
      const natural = first.getViewport({ scale: 1 });
      first.cleanup();
      setSizes({ 1: { width: natural.width, height: natural.height } });
      setState({ status: "ready", pdfjs, pdf });
    })().catch(() => {
      if (!cancelled) setState({ status: "error" });
    });

    return () => {
      cancelled = true;
      void task?.destroy();
    };
  }, [src]);

  // Track the width pages may use (the region minus its gutters).
  useEffect(() => {
    if (!root || typeof ResizeObserver === "undefined") return;
    const measure = () => {
      const gutter = window.matchMedia("(min-width: 768px)").matches ? GUTTER_DESKTOP : GUTTER_PHONE;
      setAreaWidth(Math.max(0, root.clientWidth - gutter * 2));
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(root);
    return () => observer.disconnect();
  }, [root]);

  const pageCount = state.status === "ready" ? state.pdf.numPages : 0;
  const fallbackSize = sizes[1] ?? { width: 612, height: 792 };
  const zoom = ZOOMS[zoomIndex];
  const fitWidth = Math.min(areaWidth || 320, MAX_FIT_WIDTH);
  // Every page fits the width at 100 %; a page that is wider or narrower than the first scales to it.
  const scaleFor = (pageNumber: number) => (fitWidth / (sizes[pageNumber] ?? fallbackSize).width) * zoom;

  const goTo = useCallback(
    (pageNumber: number, announce = true) => {
      const el = scrollRef.current;
      const target = pageNodes.current.get(pageNumber);
      if (!el || !target) return;
      const clamped = Math.min(Math.max(1, pageNumber), Math.max(1, pageCount));
      el.scrollTo({ top: target.offsetTop - 8, behavior: "auto" });
      currentRef.current = clamped;
      setCurrent(clamped);
      setPageText(String(clamped));
      if (announce) setAnnouncement(fill(labels.pageStatus, { page: clamped, total: pageCount }));
    },
    [labels.pageStatus, pageCount],
  );

  // Which page is "current" while scrolling: the one under the upper third of the region.
  const onScroll = useCallback(() => {
    const el = scrollRef.current;
    if (!el || pageNodes.current.size === 0) return;
    const line = el.scrollTop + el.clientHeight * 0.35;
    let found = 1;
    for (const [number, node] of pageNodes.current) {
      if (node.offsetTop <= line && number >= found) found = number;
    }
    if (found === currentRef.current) return;
    currentRef.current = found;
    setCurrent(found);
    setPageText(String(found));
  }, []);

  const changeZoom = useCallback(
    (next: number) => {
      const clamped = Math.min(Math.max(0, next), ZOOMS.length - 1);
      const el = scrollRef.current;
      // Keep the reader's place: remember how far down we were, restore it once pages have resized.
      if (el && el.scrollHeight > 0) restoreRatio.current = el.scrollTop / el.scrollHeight;
      setZoomIndex(clamped);
      // The visible "Zoom 125 %" is hidden on phones and from assistive technology: say it instead.
      setAnnouncement(fill(labels.zoomStatus, { percent: Math.round(ZOOMS[clamped] * 100) }));
    },
    [labels.zoomStatus],
  );

  useLayoutEffect(() => {
    const el = scrollRef.current;
    if (el && restoreRatio.current !== null) {
      el.scrollTop = restoreRatio.current * el.scrollHeight;
      restoreRatio.current = null;
    }
  }, [zoomIndex, areaWidth]);

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.ctrlKey || event.metaKey || event.altKey) return; // leave browser shortcuts alone
    const el = event.currentTarget;
    const scrollsSideways = el.scrollWidth > el.clientWidth + 1;
    switch (event.key) {
      case "ArrowRight":
      case "ArrowLeft": {
        if (scrollsSideways) return;
        const forward = (event.key === "ArrowRight") !== (document.dir === "rtl");
        event.preventDefault();
        goTo(current + (forward ? 1 : -1));
        return;
      }
      case "Home":
        event.preventDefault();
        goTo(1);
        return;
      case "End":
        event.preventDefault();
        goTo(pageCount);
        return;
      case "+":
      case "=":
        event.preventDefault();
        changeZoom(zoomIndex + 1);
        return;
      case "-":
      case "_":
        event.preventDefault();
        changeZoom(zoomIndex - 1);
        return;
      case "0":
        event.preventDefault();
        changeZoom(FIT_INDEX);
        return;
    }
  };

  const ready = state.status === "ready";
  const percent = Math.round(zoom * 100);

  return (
    <div className={cn("flex min-h-0 flex-col", className)}>
      <div
        role="toolbar"
        aria-label={labels.toolbar}
        aria-controls="pdf-scroll"
        className="flex flex-wrap items-center gap-x-1 gap-y-1 border-b border-line bg-white px-2 py-1 md:px-4"
      >
        <IconButton
          icon={ChevronLeft}
          flipInRtl
          label={labels.previousPage}
          disabled={!ready || current <= 1}
          onClick={() => goTo(current - 1)}
        />
        <label className="flex items-center gap-1.5 text-body-s text-ink-600">
          <span className="sr-only">{labels.pageField}</span>
          <input
            type="text"
            inputMode="numeric"
            pattern="[0-9]*"
            value={pageText}
            disabled={!ready}
            aria-label={labels.pageField}
            onChange={(event) => setPageText(event.target.value.replace(/\D/g, "").slice(0, 4))}
            onBlur={() => setPageText(String(current))}
            onKeyDown={(event) => {
              if (event.key !== "Enter") return;
              event.preventDefault();
              const wanted = Number.parseInt(pageText, 10);
              if (Number.isFinite(wanted)) goTo(wanted);
            }}
            className="h-9 w-12 rounded-control border border-line bg-white px-1 text-center text-label text-ink-900 focus:border-blue-600 focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-200 disabled:bg-sky-50 disabled:text-ink-400"
          />
          <span aria-hidden>{ready ? fill(labels.pageTotal, { total: pageCount }) : ""}</span>
        </label>
        <IconButton
          icon={ChevronRight}
          flipInRtl
          label={labels.nextPage}
          disabled={!ready || current >= pageCount}
          onClick={() => goTo(current + 1)}
        />

        <span className="mx-1 hidden h-6 w-px bg-line sm:block" aria-hidden />

        <IconButton
          icon={Minus}
          label={labels.zoomOut}
          disabled={!ready || zoomIndex <= 0}
          onClick={() => changeZoom(zoomIndex - 1)}
        />
        <IconButton
          icon={Plus}
          label={labels.zoomIn}
          disabled={!ready || zoomIndex >= ZOOMS.length - 1}
          onClick={() => changeZoom(zoomIndex + 1)}
        />
        <IconButton
          icon={Maximize2}
          label={labels.fitWidth}
          disabled={!ready}
          onClick={() => changeZoom(FIT_INDEX)}
        />
        <span className="ms-1 hidden text-caption text-ink-600 sm:inline" aria-hidden>
          {ready ? fill(labels.zoomStatus, { percent }) : ""}
        </span>
      </div>

      <div
        id="pdf-scroll"
        ref={setScroller}
        role="region"
        aria-label={labels.region}
        aria-busy={state.status === "loading"}
        aria-keyshortcuts="ArrowLeft ArrowRight Home End + - 0"
        tabIndex={0}
        onKeyDown={onKeyDown}
        onScroll={onScroll}
        className="relative min-h-0 flex-1 overflow-auto overscroll-contain bg-sky-50 p-3 outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-blue-600 md:p-6"
      >
        {state.status === "loading" ? (
          <div role="status" className="flex h-full min-h-48 items-center justify-center gap-3 text-body-s text-ink-600">
            <span
              aria-hidden
              className="inline-block size-4 animate-spin rounded-pill border-2 border-current border-r-transparent"
            />
            {labels.loading}
          </div>
        ) : null}

        {state.status === "error" ? (
          <div role="alert" className="mx-auto flex max-w-md flex-col items-center gap-3 py-12 text-center">
            <div className="flex size-22 items-center justify-center rounded-pill bg-danger-50 text-danger-600">
              <Icon icon={TriangleAlert} size={36} />
            </div>
            <h2 className="text-h2 text-ink-900">{labels.errorTitle}</h2>
            <p className="text-body text-ink-600">{labels.errorBody}</p>
            <div className="mt-2 flex flex-wrap justify-center gap-3">
              <a href={downloadHref} className={buttonClasses({ variant: "primary" })}>
                <Icon icon={Download} size={20} />
                {labels.downloadPdf}
              </a>
              <a href={openHref} target="_blank" rel="noopener" className={buttonClasses({ variant: "secondary" })}>
                <Icon icon={ExternalLink} size={20} />
                {labels.openInTab}
              </a>
            </div>
          </div>
        ) : null}

        {state.status === "ready" ? (
          <div className="flex min-w-0 flex-col gap-3 md:gap-4">
            {Array.from({ length: pageCount }, (_, index) => {
              const pageNumber = index + 1;
              return (
                <PdfPage
                  key={pageNumber}
                  pdfjs={state.pdfjs}
                  pdf={state.pdf}
                  pageNumber={pageNumber}
                  scale={scaleFor(pageNumber)}
                  size={sizes[pageNumber] ?? fallbackSize}
                  root={root}
                  label={fill(labels.pageLabel, { page: pageNumber, total: pageCount })}
                  onSize={onSize}
                  register={register}
                />
              );
            })}
          </div>
        ) : null}
      </div>

      <p className="sr-only" role="status" aria-live="polite">
        {announcement}
      </p>
      <p className="hidden px-4 py-2 text-caption text-ink-400 lg:block">{labels.keys}</p>
    </div>
  );
}
