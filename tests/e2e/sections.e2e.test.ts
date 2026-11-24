/**
 * Section selection, end to end: grade → section → subjects → course → exams, in a real browser,
 * against fixture data (tests/e2e/fixtures/supabase-fixture.cjs).
 *
 * The dev project has no curriculum rows with a section yet, so these flows cannot be exercised
 * against it. The fixture uses the real section codes and names and a small TEST-ONLY curriculum
 * and set of documents (titles end in "(fixture)"). It is loaded into the server process; nothing
 * is written anywhere. Needs a production build made with the Supabase variables set (any values).
 */
import { resolve } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { type Browser, type Page, type Server, findBrowser, launchBrowser, sleep, startServer } from "./harness";

const browserPath = findBrowser();
// NODE_OPTIONS wants forward slashes, also on Windows.
const FIXTURE = resolve(__dirname, "fixtures/supabase-fixture.cjs").split("\\").join("/");

const MAIN = `(() => {
  const visible = (el) => el.checkVisibility({ checkVisibilityCSS: true, visibilityProperty: true });
  const main = [...document.querySelectorAll("main")].find(visible);
  return main ? main.innerText.replace(/\\s+/g, " ").trim() : null;
})()`;

describe.skipIf(!browserPath)("choosing a section (fixture data, production build)", () => {
  let server: Server;
  let browser: Browser;
  let page: Page;

  const path = () => page.evaluate<string>("location.pathname + location.search");
  const text = () => page.waitFor<string>(MAIN, 15_000);

  async function waitForPath(expected: string) {
    await page.waitFor(`location.pathname + location.search === ${JSON.stringify(expected)}`, 15_000);
    await sleep(400);
  }
  /** Clicks the first visible link with this exact address. */
  async function click(href: string) {
    const clicked = await page.evaluate<boolean>(`(() => {
      const visible = (el) => el.checkVisibility({ checkVisibilityCSS: true, visibilityProperty: true });
      const link = [...document.querySelectorAll("a")].filter(visible).find((a) => a.getAttribute("href") === ${JSON.stringify(href)});
      if (!link) return false;
      link.click();
      return true;
    })()`);
    expect(clicked, `a visible link to ${href}`).toBe(true);
    await waitForPath(href);
  }
  /** What a visitor reads in the main area once the page has settled on `expectedPath`. */
  async function settled(expectedPath?: string) {
    if (expectedPath) await waitForPath(expectedPath);
    return text();
  }
  async function back() {
    const before = await path();
    await page.evaluate("history.back()");
    await page.waitFor(`location.pathname + location.search !== ${JSON.stringify(before)}`, 10_000);
    await sleep(500);
  }
  async function forward() {
    const before = await path();
    await page.evaluate("history.forward()");
    await page.waitFor(`location.pathname + location.search !== ${JSON.stringify(before)}`, 10_000);
    await sleep(500);
  }

  beforeAll(async () => {
    server = await startServer({ env: { NODE_OPTIONS: `--require "${FIXTURE}"` } });
    // Cached catalogue data (the Explorer's list of grades) is prerendered into the static shell at
    // build time from whatever the database had then, and refreshed in the background on the first
    // requests. Wait until the server is answering from the fixture.
    let warm = false;
    for (let attempt = 0; attempt < 60 && !warm; attempt++) {
      const html = await (await fetch(`${server.baseUrl}/fr/explorer?level=secondaire`)).text();
      warm = html.includes("3 sections");
      if (!warm) await sleep(1000);
    }
    if (!warm) throw new Error("The server never started answering from the fixture (is the build made with the Supabase variables set?).");
    browser = await launchBrowser(browserPath as string);
  }, 180_000);

  afterAll(async () => {
    await browser?.close();
    await server?.stop();
  });

  beforeAll(async () => {
    page = await browser.newPage({ width: 1280, height: 800 });
  });

  it("a grade with sections asks for one first, in the taxonomy's order, and says how many there are", async () => {
    await page.goto(`${server.baseUrl}/fr/explorer?level=secondaire`);
    const explorer = await text();
    expect(explorer).toContain("3 sections"); // the baccalauréat row
    expect(explorer).toMatch(/1ère année\s+\d+ matières?/); // a grade without sections still counts subjects

    await click("/fr/explorer/baccalaureate");
    const chooser = await settled("/fr/explorer/baccalaureate");
    expect(chooser).toMatch(/choisis ta section/i); // headings are set in capitals by the eyebrow style
    expect(chooser).toContain("Chaque section a ses propres matières et ses propres examens.");
    // Sections, in the order of the sections table, with their subject counts (shared + own).
    expect(chooser.indexOf("Mathématiques")).toBeGreaterThan(-1);
    expect(chooser.indexOf("Mathématiques")).toBeLessThan(chooser.indexOf("Sciences expérimentales"));
    expect(chooser.indexOf("Sciences expérimentales")).toBeLessThan(chooser.indexOf("Sciences techniques"));
    // No subject is listed before a section is chosen.
    expect(chooser).not.toContain("Technologie");
    expect(chooser).not.toContain("Arabe");
  });

  it("choosing a section lists only its subjects, keeps it in the URL, and survives reload, Back and Forward", async () => {
    await click("/fr/explorer/baccalaureate?section=sciences_exp");
    const subjects = await settled("/fr/explorer/baccalaureate?section=sciences_exp");
    expect(subjects).toContain("Sciences expérimentales"); // the section in context
    expect(subjects).toContain("Changer de section");
    expect(subjects).toContain("Arabe"); // shared
    expect(subjects).toContain("Sciences physiques"); // shared and its own
    expect(subjects).toContain("Mathématiques"); // its own
    expect(subjects).not.toContain("Technologie"); // another section's subject
    // Documents are counted per subject for this section: physics = 3 of its own + 1 shared.
    expect(subjects).toMatch(/Sciences physiques\s+4 documents/);

    await page.goto(`${server.baseUrl}/fr/explorer/baccalaureate?section=sciences_exp`);
    expect(await text()).toContain("Changer de section"); // reload keeps the section

    await click("/fr/explorer/baccalaureate");
    expect(await settled("/fr/explorer/baccalaureate")).toMatch(/choisis ta section/i);
    await back();
    expect(await text()).toContain("Changer de section"); // Back to the section's subjects
    await forward();
    expect(await text()).toMatch(/choisis ta section/i); // Forward to the chooser
  });

  it("a section's course and exams stay scoped to it, with trimester filters, breadcrumbs and links", async () => {
    await click("/fr/explorer/baccalaureate?section=sciences_exp");
    await click("/fr/explorer/baccalaureate/physics?section=sciences_exp");
    const course = await settled();
    expect(course).toContain("Sciences expérimentales"); // section chip and breadcrumb
    expect(course).toContain("Physique SE — cours (fixture)");
    expect(course).toMatch(/Examens\s+3/); // 2 of its own exams + 1 shared; the tab says how many

    await click("/fr/explorer/baccalaureate/physics/exams?section=sciences_exp");
    const exams = await settled();
    expect(exams).toContain("Physique SE — contrôle 1 (fixture)");
    expect(exams).toContain("Physique SE — contrôle 2 (fixture)");
    expect(exams).toContain("Physique commune — contrôle 3 (fixture)"); // shared: physics has a shared row
    expect(exams).not.toContain("Physique ST"); // another section's exam never shows

    await click("/fr/explorer/baccalaureate/physics/exams?section=sciences_exp&term=2");
    const second = await settled();
    expect(second).toContain("Physique SE — contrôle 2 (fixture)");
    expect(second).not.toContain("contrôle 1");
    expect(second).not.toContain("Physique ST");

    await back();
    expect(await text()).toContain("Physique SE — contrôle 1 (fixture)");
    await forward();
    expect(await text()).not.toContain("contrôle 1 (fixture)");

    await page.goto(`${server.baseUrl}/fr/explorer/baccalaureate/physics/exams?section=sciences_exp&term=2`);
    const reloaded = await text();
    expect(reloaded).toContain("Physique SE — contrôle 2 (fixture)");
    expect(reloaded).not.toContain("Physique ST");
  });

  it("another section sees its own exams, never the first section's", async () => {
    await page.goto(`${server.baseUrl}/fr/explorer/baccalaureate/physics/exams?section=sciences_tech`);
    const exams = await text();
    expect(exams).toContain("Physique ST — synthèse 1 (fixture)");
    expect(exams).toContain("Physique commune — contrôle 3 (fixture)");
    expect(exams).not.toContain("Physique SE");

    // Mathematics has no shared row: each section sees only its own exams.
    await page.goto(`${server.baseUrl}/fr/explorer/baccalaureate/math/exams?section=maths`);
    const maths = await text();
    expect(maths).toContain("Maths M — contrôle 1 (fixture)");
    expect(maths).not.toContain("Maths SE");
    expect(maths).not.toContain("Maths ST");
  });

  it("a section that does not teach a subject has no such course, and a missing or unknown section goes back to the choice", async () => {
    await page.goto(`${server.baseUrl}/fr/explorer/baccalaureate/technology?section=maths`);
    expect(await text()).toMatch(/introuvable|n'existe pas/i);

    await page.goto(`${server.baseUrl}/fr/explorer/baccalaureate/physics/exams`);
    await waitForPath("/fr/explorer/baccalaureate");
    expect(await text()).toMatch(/choisis ta section/i);

    await page.goto(`${server.baseUrl}/fr/explorer/baccalaureate?section=eco_gestion`);
    const unknown = await text();
    expect(unknown).toMatch(/choisis ta section/i);
    expect(unknown).toContain("Cette section n'existe pas dans cette année");
  });

  it("a grade without sections goes straight to its subjects, with no section anywhere", async () => {
    await page.goto(`${server.baseUrl}/fr/explorer/9th-grade`);
    const grade = await text();
    expect(grade).toContain("Arabe");
    expect(grade).not.toMatch(/choisis ta section/i);
    expect(grade).not.toContain("Changer de section");

    await page.goto(`${server.baseUrl}/fr/explorer/9th-grade/math/exams`);
    const exams = await text();
    expect(exams).toContain("Maths 9e — contrôle 1 (fixture)");
    expect(exams).not.toContain("Section");
    // A stray ?section= on a grade without sections changes nothing.
    await page.goto(`${server.baseUrl}/fr/explorer/9th-grade/math/exams?section=maths`);
    expect(await text()).toContain("Maths 9e — contrôle 1 (fixture)");
  });

  it("shows the section names and labels in English too", async () => {
    await page.goto(`${server.baseUrl}/en/explorer/baccalaureate`);
    const chooser = await text();
    expect(chooser).toMatch(/choose your section/i);
    expect(chooser).toContain("Experimental Sciences");
    expect(chooser).toContain("Technical Sciences");
    expect(chooser).not.toContain("Sciences expérimentales");

    await page.goto(`${server.baseUrl}/en/explorer/baccalaureate/physics/exams?section=sciences_exp`);
    const exams = await text();
    expect(exams).toContain("Experimental Sciences");
    expect(exams).toContain("Change section");
    expect(exams).toContain("Physique SE — contrôle 1 (fixture)");
    expect(exams).not.toContain("Physique ST");
  });
});
