/**
 * Section selection, end to end: grade → section → subjects → course → exams, in a real browser
 * (production build), on desktop and phone widths, in French and English.
 *
 * The data is the dev project's real taxonomy (sections, subjects, grades, `grade_sections`) and the
 * rows of the curriculum-by-section migration, served by tests/e2e/fixtures/supabase-fixture.cjs
 * (loaded into the server process; nothing is written anywhere). Only the documents are test data:
 * their titles end in "(fixture)". The same flows were checked by hand against the live dev
 * catalogue; see docs/sections.md. Needs a production build made with the Supabase variables set.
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

const BAC_SECTIONS = ["lettres", "maths", "sciences_exp", "eco_gestion", "sciences_tech", "sciences_info", "sport"];

describe.skipIf(!browserPath)("choosing a section (real taxonomy and curriculum rows, production build)", () => {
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
  /** True when nothing sticks out sideways: the page does not scroll horizontally. */
  const fitsWidth = () => page.evaluate<boolean>("document.documentElement.scrollWidth <= window.innerWidth");

  beforeAll(async () => {
    server = await startServer({ env: { NODE_OPTIONS: `--require "${FIXTURE}"` } });
    // Cached catalogue data (the Explorer's list of grades) is prerendered into the static shell at
    // build time from whatever the database had then, and refreshed in the background on the first
    // requests. Wait until the server is answering from the fixture.
    let warm = false;
    for (let attempt = 0; attempt < 60 && !warm; attempt++) {
      const html = await (await fetch(`${server.baseUrl}/fr/explorer?level=secondaire`)).text();
      warm = html.includes("7 sections");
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

  it("the Explorer says which grades have sections, from the taxonomy", async () => {
    await page.goto(`${server.baseUrl}/fr/explorer?level=secondaire`);
    const explorer = await text();
    expect(explorer).toMatch(/2ème année\s+5 sections/);
    expect(explorer).toMatch(/3ème année\s+7 sections/);
    expect(explorer).toMatch(/Bac\s+7 sections/);
    expect(explorer).toMatch(/1ère année\s+12 matières/); // the tronc commun has no sections
  });

  it("the Bac asks for a section first, offers the real sections in the taxonomy's order, and lists no subject yet", async () => {
    await page.goto(`${server.baseUrl}/fr/explorer?level=secondaire`);
    await click("/fr/explorer/baccalaureate");
    const chooser = await settled("/fr/explorer/baccalaureate");
    expect(chooser).toMatch(/choisis ta section/i); // headings are set in capitals by the eyebrow style
    expect(chooser).toContain("Chaque section a ses propres matières et ses propres examens.");
    const order = ["Lettres", "Mathématiques", "Sciences expérimentales", "Économie et Gestion", "Sciences techniques", "Sciences de l'informatique", "Sport"];
    const positions = order.map((name) => chooser.indexOf(name));
    expect(positions.every((position) => position > -1), `all sections in ${chooser}`).toBe(true);
    expect([...positions].sort((a, b) => a - b)).toEqual(positions);
    expect(chooser).toMatch(/Sciences techniques\s+9 matières/);
    expect(chooser).toMatch(/Sport\s+6 matières/);
    // No subject is listed before a section is chosen.
    expect(chooser).not.toContain("Technologie");
    expect(chooser).not.toContain("Arabe");
  });

  it("Bac · Sciences techniques lists its own subjects, no Islamic Education, nothing from another section", async () => {
    await click("/fr/explorer/baccalaureate?section=sciences_tech");
    const subjects = await settled("/fr/explorer/baccalaureate?section=sciences_tech");
    expect(subjects).toContain("Changer de section");
    for (const name of ["Arabe", "Français", "Anglais", "Mathématiques", "Sciences physiques", "Technologie", "Informatique", "Philosophie", "Langue optionnelle"]) {
      expect(subjects, name).toContain(name);
    }
    expect(subjects).not.toContain("Éducation islamique");
    expect(subjects).not.toContain("Sciences de la vie"); // Mathématiques and Sciences expérimentales only
    expect(subjects).not.toContain("Histoire");
    expect(subjects).not.toContain("Géographie");
    // Documents are counted per subject for this section only.
    expect(subjects).toMatch(/Sciences physiques\s+4 documents/);
    expect(subjects).toMatch(/Technologie\s+1 document/);
  });

  it("no Bac section lists Islamic Education, and each section lists what the Ministry's tables give it", async () => {
    const expected: Record<string, { has: string[]; lacks: string[] }> = {
      lettres: { has: ["Histoire", "Géographie", "Philosophie"], lacks: ["Sciences physiques", "Technologie", "Sciences de la vie", "Mathématiques"] },
      maths: { has: ["Sciences physiques", "Sciences de la vie", "Mathématiques"], lacks: ["Technologie", "Histoire"] },
      sciences_exp: { has: ["Sciences physiques", "Sciences de la vie", "Mathématiques"], lacks: ["Technologie", "Histoire"] },
      eco_gestion: { has: ["Histoire", "Géographie", "Mathématiques"], lacks: ["Sciences physiques", "Technologie", "Sciences de la vie"] },
      sciences_tech: { has: ["Technologie", "Sciences physiques"], lacks: ["Sciences de la vie", "Histoire"] },
      sciences_info: { has: ["Sciences physiques", "Informatique"], lacks: ["Technologie", "Histoire", "Sciences de la vie"] },
      sport: { has: ["Sciences physiques", "Philosophie"], lacks: ["Technologie", "Informatique", "Histoire"] },
    };
    for (const section of BAC_SECTIONS) {
      await page.goto(`${server.baseUrl}/fr/explorer/baccalaureate?section=${section}`);
      const subjects = await text();
      expect(subjects, section).not.toMatch(/choisis ta section/i);
      expect(subjects, section).not.toContain("Éducation islamique");
      expect(subjects, section).not.toContain("Éducation civique");
      for (const name of expected[section].has) expect(subjects, `${section} has ${name}`).toContain(name);
      for (const name of expected[section].lacks) expect(subjects, `${section} lacks ${name}`).not.toContain(name);
    }
  });

  it("the section survives reload, Back and Forward", async () => {
    await page.goto(`${server.baseUrl}/fr/explorer/baccalaureate?section=sciences_tech`);
    expect(await text()).toContain("Changer de section");
    await click("/fr/explorer/baccalaureate");
    expect(await settled("/fr/explorer/baccalaureate")).toMatch(/choisis ta section/i);
    await back();
    expect(await text()).toContain("Changer de section"); // Back to the section's subjects
    await forward();
    expect(await text()).toMatch(/choisis ta section/i); // Forward to the chooser
  });

  it("a section's course and exams stay scoped to it, with trimester filters, breadcrumbs and links", async () => {
    await page.goto(`${server.baseUrl}/fr/explorer/baccalaureate?section=sciences_tech`);
    await click("/fr/explorer/baccalaureate/physics?section=sciences_tech");
    const course = await settled();
    expect(course).toContain("Sciences techniques"); // section chip and breadcrumb
    expect(course).toContain("Physique ST — cours (fixture)");
    expect(course).toMatch(/Examens\s+3/); // 2 contrôles + 1 synthèse; the tab says how many

    await click("/fr/explorer/baccalaureate/physics/exams?section=sciences_tech");
    const exams = await settled();
    expect(exams).toContain("Physique ST — contrôle 1 (fixture)");
    expect(exams).toContain("Physique ST — contrôle 2 (fixture)");
    expect(exams).toContain("Physique ST — synthèse 1 (fixture)");
    for (const other of ["Physique SE", "Physique M ", "non classée"]) expect(exams, other).not.toContain(other);

    await click("/fr/explorer/baccalaureate/physics/exams?section=sciences_tech&term=2");
    const second = await settled();
    expect(second).toContain("Physique ST — contrôle 2 (fixture)");
    expect(second).not.toContain("contrôle 1");
    expect(second).not.toContain("Physique SE");

    await back();
    expect(await text()).toContain("Physique ST — contrôle 1 (fixture)");
    await forward();
    expect(await text()).not.toContain("contrôle 1 (fixture)");

    await page.goto(`${server.baseUrl}/fr/explorer/baccalaureate/physics/exams?section=sciences_tech&term=2`);
    const reloaded = await text();
    expect(reloaded).toContain("Physique ST — contrôle 2 (fixture)");
    expect(reloaded).not.toContain("Physique SE");
  });

  it("another section sees its own exams, never Sciences techniques'", async () => {
    await page.goto(`${server.baseUrl}/fr/explorer/baccalaureate/physics/exams?section=sciences_exp`);
    const exams = await text();
    expect(exams).toContain("Physique SE — contrôle 1 (fixture)");
    expect(exams).not.toContain("Physique ST");
    expect(exams).not.toContain("non classée"); // an unfiled document belongs to no section

    await page.goto(`${server.baseUrl}/fr/explorer/baccalaureate/math/exams?section=maths`);
    const maths = await text();
    expect(maths).toContain("Maths M — contrôle 1 (fixture)");
    expect(maths).not.toContain("Maths SE");
    expect(maths).not.toContain("Maths ST");
  });

  it("a section that does not teach a subject has no such course, and a missing or unknown section goes back to the choice", async () => {
    await page.goto(`${server.baseUrl}/fr/explorer/baccalaureate/technology?section=maths`);
    expect(await text()).toMatch(/introuvable|n'existe pas/i);
    await page.goto(`${server.baseUrl}/fr/explorer/baccalaureate/physics?section=lettres`);
    expect(await text()).toMatch(/introuvable|n'existe pas/i);

    await page.goto(`${server.baseUrl}/fr/explorer/baccalaureate/physics/exams`);
    await waitForPath("/fr/explorer/baccalaureate");
    expect(await text()).toMatch(/choisis ta section/i);

    await page.goto(`${server.baseUrl}/fr/explorer/baccalaureate?section=nonsense`);
    const unknown = await text();
    expect(unknown).toMatch(/choisis ta section/i);
    expect(unknown).toContain("Cette section n'existe pas dans cette année");
  });

  it("2ème année: four tracks and Sport; a track whose subjects are not listed says so instead of falling back", async () => {
    await page.goto(`${server.baseUrl}/fr/explorer/sophomore`);
    const chooser = await text();
    expect(chooser).toMatch(/choisis ta section/i);
    for (const name of ["Sciences", "Lettres", "Économie et Services", "Technologies de l'informatique", "Sport"]) expect(chooser, name).toContain(name);
    expect(chooser).toMatch(/Sport\s+Matières bientôt disponibles/);
    expect(chooser).not.toContain("Arabe");

    await page.goto(`${server.baseUrl}/fr/explorer/sophomore?section=sciences`);
    const sciences = await text();
    expect(sciences).toContain("Technologie");
    expect(sciences).toContain("Éducation islamique"); // a 2ème subject of every track
    expect(sciences).not.toContain("Informatique");

    await page.goto(`${server.baseUrl}/fr/explorer/sophomore?section=sport`);
    const sport = await text();
    expect(sport).toContain("Les matières de cette section apparaîtront ici.");
    expect(sport).not.toContain("Arabe"); // no other section's (or grade-wide) list stands in for it
  });

  it("3ème année: Sciences techniques has Technologie, no Islamic Education; Lettres has Éducation civique", async () => {
    await page.goto(`${server.baseUrl}/fr/explorer/junior?section=sciences_tech`);
    const tech = await text();
    expect(tech).toContain("Technologie");
    expect(tech).not.toContain("Éducation islamique");
    expect(tech).not.toContain("Éducation civique");
    await page.goto(`${server.baseUrl}/fr/explorer/junior?section=lettres`);
    const lettres = await text();
    expect(lettres).toContain("Éducation civique");
    expect(lettres).toContain("Éducation islamique");
    expect(lettres).not.toContain("Sciences physiques");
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

    await page.goto(`${server.baseUrl}/en/explorer/baccalaureate?section=sciences_tech`);
    const subjects = await text();
    expect(subjects).toContain("Technology");
    expect(subjects).not.toContain("Islamic Education");
    expect(subjects).toContain("Change section");

    await page.goto(`${server.baseUrl}/en/explorer/baccalaureate/physics/exams?section=sciences_tech`);
    const exams = await text();
    expect(exams).toContain("Technical Sciences");
    expect(exams).toContain("Physique ST — contrôle 1 (fixture)");
    expect(exams).not.toContain("Physique SE");

    await page.goto(`${server.baseUrl}/en/explorer/junior?section=sport`);
    expect(await text()).toContain("Subjects for this section will appear here.");
  });

  it("works on a phone: the choice is visible, tappable and fits the screen, and the section follows the student down", async () => {
    const phone = await browser.newPage({ width: 390, height: 844, mobile: true });
    const original = page;
    page = phone;
    try {
      await page.goto(`${server.baseUrl}/fr/explorer/baccalaureate`);
      const chooser = await text();
      expect(chooser).toMatch(/choisis ta section/i);
      expect(chooser).toContain("Chaque section a ses propres matières"); // the lead line shows on phones too
      expect(chooser).toContain("Sciences techniques");
      expect(await fitsWidth()).toBe(true);

      await click("/fr/explorer/baccalaureate?section=sciences_tech");
      const subjects = await settled("/fr/explorer/baccalaureate?section=sciences_tech");
      expect(subjects).toContain("Technologie");
      expect(subjects).not.toContain("Éducation islamique");
      expect(await fitsWidth()).toBe(true);

      await click("/fr/explorer/baccalaureate/physics?section=sciences_tech");
      await click("/fr/explorer/baccalaureate/physics/exams?section=sciences_tech");
      const exams = await settled();
      expect(exams).toContain("Physique ST — contrôle 1 (fixture)");
      expect(exams).not.toContain("Physique SE");
      expect(await fitsWidth()).toBe(true);

      // Every filter link on the phone keeps the section.
      const hrefs = await page.evaluate<string[]>(`[...document.querySelectorAll("main a")].map((a) => a.getAttribute("href")).filter((h) => h && h.includes("/physics/exams"))`);
      expect(hrefs.length).toBeGreaterThan(0);
      for (const href of hrefs) expect(href, href).toContain("section=sciences_tech");
    } finally {
      page = original;
      await phone.close();
    }
  });
});
