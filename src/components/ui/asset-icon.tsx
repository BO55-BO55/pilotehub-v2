import { cn } from "@/lib/utils";

/**
 * Icons exported from Figma (public/icons). The Figma file was drawn with an earlier Lucide
 * release; where lucide-react 1.x redrew an icon (book-open, pencil-line, clipboard-list,
 * circle-help, file-text, search, cpu, scale, moon-star) the exported asset is used instead so
 * the geometry matches the design exactly. Icons that are identical in lucide-react keep using
 * the Icon component.
 *
 * The file is drawn through a CSS mask in the current text colour, so one export serves every
 * state (e.g. active and inactive tabs). Each asset is rendered at its exported size.
 */
const ASSETS = {
  "book-open-20": 20,
  "book-open-22": 22,
  "book-open-28": 28,
  "book-open-36": 36,
  "pencil-line-20": 20,
  "pencil-line-22": 22,
  "clipboard-list-20": 20,
  "clipboard-list-22": 22,
  "circle-help-22": 22,
  "file-text-24": 24,
  "search-22": 22,
  "search-24": 24,
  "search-36": 36,
} as const;

export type AssetIconName = keyof typeof ASSETS;

function MaskIcon({ src, size, className }: { src: string; size: number; className?: string }) {
  const url = `url("${src}")`;
  return (
    <span
      aria-hidden
      className={cn(
        "inline-block shrink-0 bg-current forced-color-adjust-none forced-colors:bg-[CanvasText]",
        className,
      )}
      style={{
        width: size,
        height: size,
        maskImage: url,
        WebkitMaskImage: url,
        maskRepeat: "no-repeat",
        WebkitMaskRepeat: "no-repeat",
        maskSize: "100% 100%",
        WebkitMaskSize: "100% 100%",
      }}
    />
  );
}

export function AssetIcon({ name, className }: { name: AssetIconName; className?: string }) {
  return <MaskIcon src={`/icons/${name}.svg`} size={ASSETS[name]} className={className} />;
}

/** Subject glyphs from Figma "Mobile / 03 Subjects" (22 px), keyed by subject slug. */
const SUBJECT_GLYPHS = new Set([
  "arabic",
  "french",
  "english",
  "math",
  "physics",
  "science",
  "technology",
  "computer-science",
  "islamic-education",
  "civic-education",
  "geography",
  "history",
]);

/**
 * Glyph for a subject tile. Subjects without a designed glyph (Philosophy, Optional Language,
 * or any subject added later) use the generic book icon of the design system.
 */
export function SubjectGlyph({ slug, className }: { slug: string; className?: string }) {
  if (SUBJECT_GLYPHS.has(slug)) {
    return <MaskIcon src={`/icons/subjects/${slug}.svg`} size={22} className={className} />;
  }
  return <AssetIcon name="book-open-22" className={className} />;
}
