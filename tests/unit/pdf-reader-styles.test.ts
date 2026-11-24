import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const read = (path: string) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");

describe("PDF reader text layer", () => {
  const reader = read("src/components/catalogue/pdf-reader.tsx");
  const css = read("src/app/globals.css");

  it("keeps the text layer invisible and positioned in the stylesheet", () => {
    expect(css).toMatch(/\.textLayer\s*\{[^}]*position:\s*absolute/);
    expect(css).toMatch(/\.textLayer\s*:is\(span,\s*br\)\s*\{[^}]*color:\s*transparent/);
    expect(css).toContain(".markedContent");
  });

  it("repeats the critical rules inline, so a missing stylesheet block cannot leak raw text", () => {
    // Observed once on a Vercel build: the .textLayer rules were absent and every page's text
    // appeared below the last page. The reader must not depend on that block alone.
    expect(reader).toMatch(/TEXT_LAYER_STYLE[^=]*=\s*\{[^}]*position:\s*"absolute"[^}]*color:\s*"transparent"/);
    expect(reader).toContain("style={TEXT_LAYER_STYLE}");
  });

  it("clips every page to its own box", () => {
    expect(reader).toMatch(/className="relative mx-auto shrink-0 overflow-hidden/);
  });
});
