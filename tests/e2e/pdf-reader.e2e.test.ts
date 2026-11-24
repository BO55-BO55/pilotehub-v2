/**
 * Regression test: the PDF reader must not leak the PDF's extracted text as raw text after the pages.
 *
 * Seen on a deployed preview: below the last page, the text of the last page ("Annexe (à rendre avec
 * la copie)", "Figure 3", "Face A", …) appeared as plain text. The reader lays an invisible text layer
 * over each page's canvas (so text stays selectable and readable by screen readers); when the
 * stylesheet block that makes that layer invisible and absolutely positioned was missing from a
 * build, the layer fell out of the page. The reader now clips each page and styles its text layer
 * inline, and `npm run build` fails when the compiled stylesheet lacks the rules.
 *
 * Uses a real PDF from the catalogue (any published PDF; skips when there is none).
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { type Browser, type Server, type Viewport, findBrowser, launchBrowser, startServer } from "./harness";

const browserPath = findBrowser();

const VIEWPORTS: Array<Viewport & { name: string }> = [
  { name: "desktop", width: 1280, height: 800 },
  { name: "phone", width: 390, height: 844, mobile: true },
];

interface Report {
  pages: number;
  paintedPages: number;
  textSpans: number;
  /** Spans that are not absolutely positioned or are painted (not transparent). */
  visibleSpans: number;
  /** Text-layer elements reaching outside their page. */
  outsidePage: number;
  /** Pixels between the bottom of the last page and the end of the scroll area. */
  spaceAfterLastPage: number;
  /** Characters of text found in the scroll area outside any page. */
  strayCharacters: number;
}

const REPORT = `(() => {
  const scroll = document.getElementById("pdf-scroll");
  if (!scroll) return null;
  const pages = [...scroll.querySelectorAll('[role="group"][data-page]')];
  const last = pages[pages.length - 1];
  const spans = [...scroll.querySelectorAll(".textLayer span")];
  const outside = [...scroll.querySelectorAll(".textLayer, .textLayer span")].filter((el) => {
    const page = el.closest('[role="group"][data-page]');
    const a = el.getBoundingClientRect();
    const b = page.getBoundingClientRect();
    return a.width > 0 && (a.right > b.right + 1 || a.bottom > b.bottom + 1 || a.left < b.left - 1 || a.top < b.top - 1);
  });
  // Text that sits in the scroll area but not inside a page.
  let stray = 0;
  const walker = document.createTreeWalker(scroll, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    if (!node.parentElement.closest('[role="group"][data-page]') && node.textContent.trim()) {
      if (!node.parentElement.closest('[role="status"], [role="alert"]')) stray += node.textContent.trim().length;
    }
  }
  return {
    pages: pages.length,
    paintedPages: pages.filter((p) => { const c = p.querySelector("canvas"); return c && c.width > 0; }).length,
    textSpans: spans.length,
    visibleSpans: spans.filter((s) => { const cs = getComputedStyle(s); return cs.position !== "absolute" || (cs.color !== "rgba(0, 0, 0, 0)" && cs.color !== "transparent"); }).length,
    outsidePage: outside.length,
    spaceAfterLastPage: Math.round(scroll.scrollHeight - (last.offsetTop + last.offsetHeight)),
    strayCharacters: stray,
  };
})()`;

describe.skipIf(!browserPath)("PDF reader text layer (real PDF, production build)", () => {
  let server: Server;
  let browser: Browser;
  let documentIds: string[] = [];

  beforeAll(async () => {
    server = await startServer();
    browser = await launchBrowser(browserPath as string);
    const home = await (await fetch(`${server.baseUrl}/fr`)).text();
    documentIds = [...new Set([...home.matchAll(/href="\/fr\/documents\/([\w-]+)"/g)].map((match) => match[1]))];
  }, 120_000);

  afterAll(async () => {
    await browser?.close();
    await server?.stop();
  });

  for (const viewport of VIEWPORTS) {
    it(`shows no stray text after the last page (${viewport.name})`, async ({ skip }) => {
      if (documentIds.length === 0) return skip();
      const page = await browser.newPage(viewport);
      await page.send("Page.bringToFront");

      // The first published document the reader can draw AND that has a text layer (scanned PDFs have
      // none, and the test would pass without proving anything).
      let opened = false;
      for (const id of documentIds) {
        await page.goto(`${server.baseUrl}/fr/documents/${id}/read`);
        try {
          await page.waitFor(`document.querySelectorAll('#pdf-scroll .textLayer span').length > 0`, 20_000);
          opened = true;
          break;
        } catch {
          /* not drawable, or an image-only PDF: try the next document */
        }
      }
      if (!opened) return skip();

      // Read to the very end, so the last page is drawn and its text layer exists.
      await page.waitFor(`document.querySelectorAll('#pdf-scroll canvas').length > 0`);
      await page.evaluate(`(() => { const s = document.getElementById("pdf-scroll"); s.scrollTop = s.scrollHeight; })()`);
      const report = await page.waitFor<Report>(
        `(() => { const r = ${REPORT}; return r && r.pages > 0 && document.querySelector('#pdf-scroll [data-page]:last-child canvas')?.width > 0 && r.textSpans > 0 ? r : null; })()`,
        30_000,
      );

      expect(report.visibleSpans, "every text span is invisible and absolutely positioned").toBe(0);
      expect(report.outsidePage, "nothing of the text layer reaches outside its page").toBe(0);
      expect(report.strayCharacters, "no text in the reader outside the pages").toBe(0);
      // The scroll area ends with the last page plus its gutter, not with extra content.
      expect(report.spaceAfterLastPage, "space after the last page").toBeLessThanOrEqual(48);
      // The text is still there for selection and screen readers.
      expect(report.textSpans).toBeGreaterThan(0);
    }, 120_000);
  }
});
