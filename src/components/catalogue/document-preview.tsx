import { cn } from "@/lib/utils";

/** Line widths of the Figma "Preview" page illustration (px). */
const LINES = [190, 170, 185, 120, 180, 160, 175, 100, 185, 150];

/**
 * Figma "Mobile / 05 Document" preview: a sky panel holding a stylised page with the
 * document title and text lines. Decorative: the real file opens in a new tab.
 */
export function DocumentPreview({ title, className }: { title: string; className?: string }) {
  return (
    <div
      aria-hidden
      className={cn("flex h-90 items-center justify-center overflow-hidden rounded-panel bg-sky-50 p-5", className)}
    >
      <div className="flex h-80 w-[14.375rem] flex-col gap-2.5 overflow-hidden rounded-lg bg-white p-5 shadow-card">
        <p className="line-clamp-2 text-label text-ink-900">{title}</p>
        {LINES.map((width, index) => (
          <span key={index} className="block h-1.5 shrink-0 rounded-[3px] bg-line" style={{ width }} />
        ))}
      </div>
    </div>
  );
}
