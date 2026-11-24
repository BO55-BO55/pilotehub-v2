/**
 * Regression test: pages reached by soft navigation must show what a fresh page load of the same URL
 * shows (real browser, production build).
 *
 * The bug: arriving on a course through Home/Explorer → grade → subject and then switching between
 * Courses / Exercises / Exams changed the address, the title and nothing else — the tab and the
 * document list stayed on the first category. Direct loads were fine, so server-rendered pages and
 * unit tests never showed it. Cause: Next.js 16.4's `experimental.varyParams` lets the router share
 * a page's cache entry between URLs unless the server saw the page read the params. A page that
 * reads them inside a <Suspense> child (ours, to keep the static shell) reads them after the server
 * stops watching, so every `/…/exercises`, `/…/exams` and `?term=` URL was served the content of
 * the first one. `next.config.ts` turns the flag off; this test fails if the behaviour comes back
 * (for example after a Next.js upgrade).
 *
 * The test needs a production build (`npm run build`, or just `npm run test:e2e`) and any
 * Chromium-based browser (see tests/e2e/harness.ts). It reads the catalogue like the site does, so
 * it also needs the Supabase public variables in `.env.local`; without catalogue data it skips.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { type Browser, type Page, type Server, type Viewport, findBrowser, launchBrowser, sleep, startServer } from "./harness";

const browserPath = findBrowser();

/** What a visitor sees of the page's main content: comparable between a soft navigation and a load. */
interface View {
  url: string;
  /** The current category tab's address, or null when the page has no tabs. */
  tab: string | null;
  /** The label of the content region (the category's name on a course page). */
  section: string | null;
  text: string;
}

const VIEW = `(() => {
  const visible = (el) => el.checkVisibility({ checkVisibilityCSS: true, visibilityProperty: true });
  // Next keeps earlier pages mounted but hidden, so only the visible <main> counts.
  const main = [...document.querySelectorAll("main")].find(visible);
  if (!main) return null;
  const tab = [...main.querySelectorAll('nav a[aria-current="page"]')].find(visible);
  const section = [...main.querySelectorAll("section[aria-label]")].find(visible);
  return {
    url: location.pathname + location.search,
    tab: tab ? tab.getAttribute("href") : null,
    section: section ? section.getAttribute("aria-label") : null,
    text: main.innerText.replace(/\\s+/g, " ").trim(),
  };
})()`;

/** Shown when a page does not settle on the expected content, to make failures self-explanatory. */
const DIAGNOSTIC = `(async () => JSON.stringify({
  href: location.href,
  state: document.readyState,
  navigation: performance.getEntriesByType("navigation")[0]?.type,
  // A page in a background tab never gets animation frames, which React uses to reveal streamed content.
  visibility: document.visibilityState,
  // Unresolved streamed boundaries (<template id="B:…">) mean the HTML stream stopped early.
  pendingBoundaries: document.querySelectorAll('template[id^="B:"]').length,
  htmlBytes: document.documentElement.outerHTML.length,
  freshHtmlBytes: (await (await fetch(location.href, { cache: "no-store" })).text()).length,
  mains: [...document.querySelectorAll("main")].map((m) => m.checkVisibility({ checkVisibilityCSS: true, visibilityProperty: true })),
  loading: [...document.querySelectorAll('[role="status"]')].map((s) => s.textContent.trim().slice(0, 24)),
  body: document.body.innerText.replace(/\\s+/g, " ").slice(0, 160),
}))()`;

interface Course {
  levelHref: string;
  gradeHref: string;
  subjectHref: string;
  hasExamFilters: boolean;
  documentHrefs: string[];
}

const VIEWPORTS = [
  { name: "desktop", width: 1280, height: 800, mobile: false },
  { name: "phone", width: 390, height: 844, mobile: true },
];

const exact = (href: string) => new RegExp(`^${href.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`);

describe.skipIf(!browserPath)("navigation through the real client router (production build)", () => {
  let server: Server;
  let browser: Browser;
  let course: Course | null = null;
  let levelHrefs: string[] = [];
  let gradeHrefs: string[] = [];
  const references = new Map<string, Page>();
  const fresh = new Map<string, View>();

  const html = async (path: string) => (await fetch(server.baseUrl + path)).text();
  const hrefs = (page: string, pattern: RegExp) =>
    [...new Set([...page.matchAll(/href="([^"]+)"/g)].map((match) => match[1].replace(/&amp;/g, "&")))].filter((href) => pattern.test(href));

  /** What a fresh page load of `url` shows at this viewport: the reference every soft navigation must equal. */
  async function freshView(url: string, viewport: Viewport): Promise<View> {
    const key = `${viewport.width}x${viewport.height}`;
    const known = fresh.get(`${key} ${url}`);
    if (known) return known;
    let reference = references.get(key);
    if (!reference) {
      reference = await browser.newPage(viewport);
      references.set(key, reference);
    }
    await reference.goto(server.baseUrl + url);
    const view = await reference.waitFor<View>(`(() => { const view = ${VIEW}; return view && !document.querySelector("[data-link-pending]") ? view : null; })()`);
    fresh.set(`${key} ${url}`, view);
    return view;
  }

  /** The page in `page` must settle on exactly what a fresh load of its current address shows. */
  async function expectSameAsFreshLoad(page: Page, label: string): Promise<View> {
    const url = await page.evaluate<string>("location.pathname + location.search");
    const expected = await freshView(url, page.viewport ?? { width: 1280, height: 800 });
    const deadline = Date.now() + 20_000; // generous: the first requests after a build are slow
    let actual: View | null = null;
    while (Date.now() < deadline) {
      actual = await page.evaluate<View | null>(VIEW);
      if (actual && JSON.stringify(actual) === JSON.stringify(expected)) return actual;
      await sleep(150);
    }
    const diagnostic = await page.evaluate<string>(DIAGNOSTIC).catch((error: Error) => `diagnostic failed: ${error.message}`);
    const serverLog = server.log().trim().slice(-600);
    const pageErrors = page.errors.slice(-5).join("\n");
    expect(
      actual,
      `${label}: the page does not match a fresh load of ${url}\n${diagnostic}${pageErrors ? `\npage errors:\n${pageErrors}` : ""}${serverLog ? `\nserver log:\n${serverLog}` : ""}`,
    ).toEqual(expected);
    return expected;
  }

  /**
   * Loads every address a scenario will visit in a reference tab BEFORE the scenario starts. Only the
   * front tab prefetches links, and the bug needs prefetched pages: if the tab under test lost the
   * front to a reference tab mid-scenario, it would quietly stop reproducing the bug.
   */
  async function warm(viewport: Viewport, urls: string[]): Promise<void> {
    for (const url of urls) await freshView(url, viewport);
  }

  /**
   * Clicks the first visible link whose address matches; returns the address. The page streams its
   * content in after the address changes, so the link is waited for (up to 20 s) rather than expected
   * to be there already.
   */
  async function clickNow(page: Page, pattern: RegExp): Promise<string> {
    await page.send("Page.bringToFront");
    const script = `(() => {
      const visible = (el) => el.checkVisibility({ checkVisibilityCSS: true, visibilityProperty: true });
      const pattern = new RegExp(${JSON.stringify(pattern.source)});
      const link = [...document.querySelectorAll("a")].filter(visible).find((a) => pattern.test(a.getAttribute("href") || ""));
      if (!link) return null;
      link.click();
      return link.getAttribute("href");
    })()`;
    const deadline = Date.now() + 20_000;
    let href: string | null = null;
    while (!href && Date.now() < deadline) {
      href = await page.evaluate<string | null>(script);
      if (!href) await sleep(100);
    }
    if (!href) throw new Error(`No visible link matching ${pattern} on ${await page.evaluate<string>("location.href")}`);
    return href;
  }

  async function click(page: Page, pattern: RegExp): Promise<string> {
    const href = await clickNow(page, pattern);
    await page.waitFor(`location.pathname + location.search === ${JSON.stringify(href)}`, 15_000);
    return href;
  }

  async function goBackOrForward(page: Page, direction: "back" | "forward"): Promise<void> {
    const before = await page.evaluate<string>("location.pathname + location.search");
    await page.evaluate(`history.${direction}()`);
    await page.waitFor(`location.pathname + location.search !== ${JSON.stringify(before)}`, 10_000);
  }

  beforeAll(async () => {
    server = await startServer();
    browser = await launchBrowser(browserPath as string);

    // The first answers after a build can still be the build-time shell (cached catalogue data is
    // refreshed in the background), so wait until the home page lists the school levels; otherwise
    // the discovery below would find nothing and the tests would skip without saying why.
    let home = await html("/fr");
    for (let attempt = 0; attempt < 30 && !home.includes("/fr/explorer?level="); attempt++) {
      await sleep(1000);
      home = await html("/fr");
    }

    // Find a real course the way a visitor would, preferring one that has exam filters.
    levelHrefs = ["/fr/explorer", ...hrefs(home, /^\/fr\/explorer\?level=[\w-]+$/)];
    let fallback: Course | null = null;
    outer: for (const levelHref of levelHrefs) {
      const grades = hrefs(await html(levelHref), /^\/fr\/explorer\/[^/?]+$/);
      if (levelHref === levelHrefs[0] || gradeHrefs.length === 0) gradeHrefs = grades;
      for (const gradeHref of grades) {
        for (const subjectHref of hrefs(await html(gradeHref), /^\/fr\/explorer\/[^/]+\/[^/?]+$/)) {
          const exams = await html(`${subjectHref}/exams`);
          const candidate: Course = {
            levelHref,
            gradeHref,
            subjectHref,
            hasExamFilters: hrefs(exams, new RegExp(`^${subjectHref}/exams\\?term=\\d$`)).length > 0,
            documentHrefs: hrefs(exams, /^\/fr\/documents\/[\w-]+$/),
          };
          fallback ??= candidate;
          if (candidate.hasExamFilters && candidate.documentHrefs.length >= 2) {
            course = candidate;
            break outer;
          }
        }
      }
    }
    course ??= fallback;
  }, 180_000);

  afterAll(async () => {
    await browser?.close();
    await server?.stop();
  });

  for (const viewport of VIEWPORTS) {
    it(
      `Home → grade → subject → Courses / Exercises / Exams stays in step with the URL (${viewport.name})`,
      async ({ skip }) => {
        if (!course) return skip();
        const { subjectHref } = course;
        const tabs = { courses: subjectHref, exercises: `${subjectHref}/exercises`, exams: `${subjectHref}/exams` } as const;
        await warm(viewport, [course.levelHref, course.gradeHref, ...Object.values(tabs)]);
        const page = await browser.newPage(viewport);

        // Arrive the way the bug needs: by soft navigation through the selection, not by a page load.
        await page.goto(`${server.baseUrl}/fr`);
        await click(page, exact(course.levelHref));
        await click(page, exact(course.gradeHref));
        await click(page, exact(subjectHref));
        const arrived = await expectSameAsFreshLoad(page, "arriving on the subject");
        expect(arrived.tab).toBe(tabs.courses);

        // Switching tabs, one at a time.
        for (const key of ["exercises", "exams", "courses", "exams", "exercises", "courses"] as const) {
          await click(page, exact(tabs[key]));
          const view = await expectSameAsFreshLoad(page, `tab ${key}`);
          expect(view.tab, `selected tab after clicking ${key}`).toBe(tabs[key]);
        }

        // Switching tabs quickly, without waiting for each one to finish loading.
        for (const key of ["exercises", "exams", "courses", "exercises", "exams"] as const) {
          await clickNow(page, exact(tabs[key]));
          await sleep(120);
        }
        expect((await expectSameAsFreshLoad(page, "after rapid switching")).tab).toBe(tabs.exams);

        // Back and Forward through everything above.
        for (let step = 1; step <= 4; step++) {
          await goBackOrForward(page, "back");
          await expectSameAsFreshLoad(page, `Back ${step}`);
        }
        for (let step = 1; step <= 3; step++) {
          await goBackOrForward(page, "forward");
          await expectSameAsFreshLoad(page, `Forward ${step}`);
        }

        // A reload lands on the same thing.
        await page.goto(`${server.baseUrl}${await page.evaluate<string>("location.pathname + location.search")}`);
        await expectSameAsFreshLoad(page, "after reload");
      },
      120_000,
    );
  }

  it("exam trimester filters follow the URL too", async ({ skip }) => {
    if (!course?.hasExamFilters) return skip();
    const exams = `${course.subjectHref}/exams`;
    await warm(VIEWPORTS[0], [course.levelHref, course.gradeHref, course.subjectHref, exams, ...["1", "2", "3"].map((term) => `${exams}?term=${term}`)]);
    const page = await browser.newPage(VIEWPORTS[0]);
    await page.goto(`${server.baseUrl}/fr`);
    await click(page, exact(course.levelHref));
    await click(page, exact(course.gradeHref));
    await click(page, exact(course.subjectHref));
    await click(page, exact(exams));
    await expectSameAsFreshLoad(page, "exams tab");
    for (const term of ["2", "1", "3"]) {
      await click(page, exact(`${exams}?term=${term}`));
      await expectSameAsFreshLoad(page, `trimester ${term}`);
    }
    await click(page, exact(exams));
    await expectSameAsFreshLoad(page, "all trimesters");
    await goBackOrForward(page, "back");
    await expectSameAsFreshLoad(page, "Back to trimester 3");
  }, 120_000);

  it("Explorer level chips and grade pages follow the URL", async ({ skip }) => {
    if (levelHrefs.length < 2 || gradeHrefs.length < 2) return skip();
    await warm(VIEWPORTS[0], [...levelHrefs, gradeHrefs[0], gradeHrefs[1]]);
    const page = await browser.newPage(VIEWPORTS[0]);
    await page.goto(`${server.baseUrl}/fr`);
    await click(page, exact(levelHrefs[0]));
    await expectSameAsFreshLoad(page, "Explorer");
    for (const levelHref of [...levelHrefs.slice(1), levelHrefs[0]]) {
      await click(page, exact(levelHref));
      await expectSameAsFreshLoad(page, `level ${levelHref}`);
    }
    await goBackOrForward(page, "back");
    await expectSameAsFreshLoad(page, "Back to the previous level");
    await click(page, exact(levelHrefs[0]));
    await expectSameAsFreshLoad(page, "the first level again");

    // Two grades one after the other, through Back.
    await click(page, exact(gradeHrefs[0]));
    const first = await expectSameAsFreshLoad(page, "first grade");
    await goBackOrForward(page, "back");
    await click(page, exact(gradeHrefs[1]));
    const second = await expectSameAsFreshLoad(page, "second grade");
    expect(second.text, "the second grade page must not show the first grade's content").not.toBe(first.text);
  }, 120_000);

  it("document pages follow the URL", async ({ skip }) => {
    if (!course || course.documentHrefs.length < 2) return skip();
    const exams = `${course.subjectHref}/exams`;
    await warm(VIEWPORTS[0], [exams, course.documentHrefs[0], course.documentHrefs[1]]);
    const page = await browser.newPage(VIEWPORTS[0]);
    await page.goto(`${server.baseUrl}${exams}`);
    await page.waitFor(VIEW);
    const first = await clickAndSettle(course.documentHrefs[0]);
    await goBackOrForward(page, "back");
    const second = await clickAndSettle(course.documentHrefs[1]);
    expect(second.text, "the second document must not show the first document's content").not.toBe(first.text);

    async function clickAndSettle(href: string): Promise<View> {
      await click(page, exact(href));
      return expectSameAsFreshLoad(page, `document ${href}`);
    }
  }, 120_000);
});
