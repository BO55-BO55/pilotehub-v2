// Runs after `next build` (npm "postbuild"): fails the build if the compiled stylesheet lost the
// PDF text-layer rules.
//
// Why: the reader draws each PDF page on a canvas and lays an invisible text layer over it, styled by
// the `.textLayer` rules in src/app/globals.css. One Vercel build of this very source came out without
// those rules, so every page's extracted text showed up as raw text below the last page. The reader
// now defends itself (see TEXT_LAYER_STYLE in components/catalogue/pdf-reader.tsx), but a build that
// silently lost the rules should not ship at all, so this makes it loud.
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

const ROOT = join(process.cwd(), ".next", "static");
const REQUIRED = [".textLayer", ".markedContent"];

function* files(dir) {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) yield* files(path);
    else yield path;
  }
}

if (!existsSync(ROOT)) {
  console.error(`check-built-css: ${ROOT} does not exist; run it right after \`next build\`.`);
  process.exit(1);
}

const stylesheets = [...files(ROOT)].filter((path) => path.endsWith(".css"));
const css = stylesheets.map((path) => readFileSync(path, "utf8")).join("\n");
const missing = REQUIRED.filter((needle) => !css.includes(needle));

if (stylesheets.length === 0 || missing.length > 0) {
  console.error(
    `check-built-css: the compiled stylesheet(s) (${stylesheets.length} file(s)) are missing ${missing.join(", ") || "all rules"}.\n` +
      "The PDF reader's text layer would render as raw text below the pages. Check src/app/globals.css and rebuild.",
  );
  process.exit(1);
}

console.log(`check-built-css: ok (${stylesheets.length} stylesheet(s), PDF text-layer rules present)`);
