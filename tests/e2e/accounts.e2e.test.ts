/**
 * Student accounts in a real browser, against production builds.
 *
 * 1. The normal build (.next, accounts not enabled: what Production and Preview run today) has no
 *    account pages and no account link.
 * 2. The accounts build (.next/accounts-e2e, scripts/build-accounts-e2e.mjs) is connected to a FAKE
 *    Supabase answered inside the test server (tests/e2e/fixtures/accounts-fixture.cjs). Two students,
 *    each in their own browser (own cookies): sign-up, the e-mail link, onboarding (grade, then a
 *    section of THAT grade), the catalogue opening on their choice, changing it later, a refused
 *    section, sign-in errors, password reset and sign-out. Nothing here reaches a real project; no
 *    account is created anywhere but in the fixture's memory.
 */
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { ACCOUNTS_E2E_ENV } from "../../scripts/build-accounts-e2e.mjs";
import { type Browser, type Page, type Server, type Viewport, findBrowser, launchBrowser, startServer } from "./harness";

const FIXTURE = resolve(__dirname, "fixtures/accounts-fixture.cjs").split("\\").join("/");
const ACCOUNTS_BUILD = ".next/accounts-e2e";
const browserPath = findBrowser();
const PASSWORD = "correct horse battery";

describe("accounts are off in the normal build (as on Production and Preview today)", () => {
  let server: Server;
  beforeAll(async () => {
    server = await startServer();
  }, 120_000);
  afterAll(async () => server?.stop());

  it("serves no account page and no account link", async () => {
    for (const path of ["/fr/sign-in", "/fr/sign-up", "/en/onboarding", "/fr/account", "/fr/forgot-password", "/fr/reset-password", "/fr/auth/confirm?token_hash=x&type=signup"]) {
      const response = await fetch(`${server.baseUrl}${path}`, { redirect: "manual" });
      expect(response.status, path).toBe(404);
    }
    const home = await (await fetch(`${server.baseUrl}/fr`)).text();
    expect(home).not.toContain('href="/fr/account"');
  });
});

describe.skipIf(!browserPath || !existsSync(join(ACCOUNTS_BUILD, "BUILD_ID")))("student accounts (accounts build, fake Supabase)", () => {
  let server: Server;
  let outboxDir: string;
  let outbox: string;
  const browsers: Browser[] = [];

  beforeAll(async () => {
    outboxDir = mkdtempSync(join(tmpdir(), "pilotehub-outbox-"));
    outbox = join(outboxDir, "outbox.json");
    server = await startServer({
      distDir: ACCOUNTS_BUILD,
      env: { ...ACCOUNTS_E2E_ENV, NODE_OPTIONS: `--require "${FIXTURE}"`, ACCOUNTS_FIXTURE_OUTBOX: outbox },
    });
  }, 180_000);

  afterAll(async () => {
    // ACCOUNTS_E2E_LOG=<file> keeps the server's whole log for debugging.
    if (process.env.ACCOUNTS_E2E_LOG && server) writeFileSync(process.env.ACCOUNTS_E2E_LOG, server.log());
    await Promise.all(browsers.map((browser) => browser.close()));
    await server?.stop();
    rmSync(outboxDir, { recursive: true, force: true });
  });

  /** A student's own browser: separate profile, so separate session cookies. */
  async function studentBrowser(viewport: Viewport = { width: 1280, height: 900 }): Promise<Page> {
    const browser = await launchBrowser(browserPath as string);
    browsers.push(browser);
    return browser.newPage(viewport);
  }

  const url = (path: string) => `${server.baseUrl}${path}`;
  const here = (page: Page) => page.evaluate<string>("location.pathname + location.search");
  /**
   * The page on screen. Next.js keeps the previous page mounted but hidden (React <Activity>) for
   * Back/Forward, so a plain document.querySelector('main') can find a page that is no longer shown.
   */
  const MAIN = "([...document.querySelectorAll('main')].find((main) => main.checkVisibility()) ?? document.body)";
  const text = (page: Page) => page.evaluate<string>(`${MAIN}.innerText`);

  /** Waits, and on timeout says where the page is and what it shows. */
  async function waitOn(page: Page, expression: string) {
    try {
      await page.waitFor(expression, 15_000);
    } catch (error) {
      const log = server.log().trim().split("\n").slice(-8).join("\n    ");
      throw new Error(`${(error as Error).message}\n  at ${await here(page)}\n  page: ${(await text(page)).replace(/\s+/g, " ").slice(0, 500)}\n  server: ${log}`);
    }
  }
  /** The form has hydrated: its submit button is enabled (src/components/account/forms.tsx). */
  const formReady = (page: Page) => waitOn(page, `!!${MAIN}.querySelector('form button[type=submit]:not([disabled])')`);
  const waitForPath = (page: Page, path: string) => waitOn(page, `location.pathname + location.search === ${JSON.stringify(path)}`);
  const waitForText = (page: Page, value: string) =>
    waitOn(page, `${MAIN}.innerText.includes(${JSON.stringify(value)})`);
  /** Fills the form's fields by name and submits it with its submit button (as a person would). */
  async function submit(page: Page, fields: Record<string, string>) {
    await formReady(page);
    await page.evaluate(`(() => {
      const form = ${MAIN}.querySelector('form');
      for (const [name, value] of Object.entries(${JSON.stringify(fields)})) {
        const radios = form.querySelectorAll('input[type=radio][name="' + name + '"]');
        if (radios.length) {
          const radio = [...radios].find((input) => input.value === value);
          if (!radio) throw new Error('no ' + name + ' option ' + value);
          radio.click();
          continue;
        }
        const field = form.querySelector('[name="' + name + '"]');
        if (!field) throw new Error('no field ' + name + ' in: ' + ${MAIN}.innerText.slice(0, 600));
        field.value = value;
        field.dispatchEvent(new Event('input', { bubbles: true }));
      }
      form.querySelector('button[type=submit]').click();
    })()`);
  }
  function lastMail(email: string, type: "signup" | "recovery"): string {
    const sent = JSON.parse(readFileSync(outbox, "utf8")) as Array<{ type: string; email: string; link: string }>;
    const mail = sent.filter((entry) => entry.email === email && entry.type === type).at(-1);
    if (!mail) throw new Error(`no ${type} e-mail for ${email}`);
    return mail.link;
  }

  async function signUpAndConfirm(page: Page, locale: "fr" | "en", email: string, checkEmailTitle: string) {
    await page.goto(url(`/${locale}/sign-up`));
    await submit(page, { email, password: PASSWORD, password_confirm: PASSWORD });
    await waitForText(page, checkEmailTitle);
    expect(await text(page)).toContain(email);
    await page.goto(lastMail(email, "signup"));
    await waitForPath(page, `/${locale}/onboarding`);
  }

  it("two students sign up, confirm their e-mail and each choose a grade and a section", async () => {
    const amel = await studentBrowser();
    const badr = await studentBrowser({ width: 390, height: 844, mobile: true });

    // Amel, in French, on a desktop.
    await amel.goto(url("/fr"));
    expect(await amel.evaluate<boolean>("!!document.querySelector('a[href=\"/fr/account\"][aria-label=\"Mon compte\"]')")).toBe(true);
    await signUpAndConfirm(amel, "fr", "amel@example.test", "Vérifie ta boîte e-mail");
    await waitForText(amel, "Ta classe");
    await submit(amel, { grade: "baccalaureate" });
    await waitForPath(amel, "/fr/onboarding?grade=baccalaureate");
    await waitForText(amel, "Ta section en Bac");
    const offered = await amel.evaluate<string[]>(`[...${MAIN}.querySelectorAll('input[name=section]')].map((input) => input.value)`);
    expect(offered).toEqual(["lettres", "maths", "sciences_exp", "eco_gestion", "sciences_tech", "sciences_info", "sport"]);
    await submit(amel, { section: "sciences_tech" });
    await waitForPath(amel, "/fr/explorer/baccalaureate?section=sciences_tech");
    await waitForText(amel, "Technologie");
    expect(await text(amel)).not.toContain("Géographie");

    // Badr, in English, on a phone: a grade with sections other than the Bac.
    await signUpAndConfirm(badr, "en", "badr@example.test", "Check your e-mail");
    await submit(badr, { grade: "sophomore" });
    await waitForText(badr, "Your section in 2nd year");
    await submit(badr, { section: "lettres" });
    await waitForPath(badr, "/en/explorer/sophomore?section=lettres");
    expect(await badr.evaluate<boolean>("document.documentElement.scrollWidth <= document.documentElement.clientWidth")).toBe(true);

    // Each home page opens on that student's own choice.
    await amel.goto(url("/fr"));
    await waitForText(amel, "Bac · Sciences techniques");
    expect(await amel.evaluate<boolean>(`!!${MAIN}.querySelector('a[href=\"/fr/explorer/baccalaureate?section=sciences_tech\"]')`)).toBe(true);
    await badr.goto(url("/en/explorer"));
    await waitForText(badr, "2nd year · Arts");
    expect(await text(badr)).not.toContain("Sciences techniques");
    expect(await text(badr)).not.toContain("Technical Sciences ·");
  }, 180_000);

  // A section of another grade cannot even be offered by the page; the server's refusal of a forged one
  // is tested in tests/unit/accounts.test.ts (the action) and supabase/tests/050_… (the database trigger).
  it("offers sections only for a grade that has them, and only that grade's sections", async () => {
    const amel = await studentBrowser();
    await amel.goto(url("/fr/sign-in"));
    await submit(amel, { email: "amel@example.test", password: PASSWORD });
    await waitForPath(amel, "/fr/explorer/baccalaureate?section=sciences_tech");

    const sectionsOffered = () => amel.evaluate<string[]>(`[...${MAIN}.querySelectorAll('input[name=section]')].map((input) => input.value)`);
    // A grade without sections, or an unknown one, in the address: back to choosing the grade.
    for (const grade of ["freshman", "5th-grade"]) {
      await amel.goto(url(`/fr/onboarding?grade=${grade}`));
      await formReady(amel);
      expect(await sectionsOffered(), grade).toEqual([]);
      expect(await amel.evaluate<number>(`${MAIN}.querySelectorAll('input[name=grade]').length`)).toBe(7);
    }
    // The 2ème année offers its own five tracks, none of the Bac's.
    await amel.goto(url("/fr/onboarding?grade=sophomore"));
    await formReady(amel);
    expect(await sectionsOffered()).toEqual(["sciences", "lettres", "eco_services", "tech_info", "sport"]);
    // Nothing was saved by looking.
    await amel.goto(url("/fr/account"));
    await waitForText(amel, "Bac · Sciences techniques");
  }, 120_000);

  it("changes the choice later from the account page, without touching the other student", async () => {
    const amel = await studentBrowser();
    await amel.goto(url("/fr/sign-in"));
    await submit(amel, { email: "amel@example.test", password: PASSWORD });
    await waitForPath(amel, "/fr/explorer/baccalaureate?section=sciences_tech");
    await amel.goto(url("/fr/account"));
    await waitForText(amel, "amel@example.test");
    await amel.evaluate(`${MAIN}.querySelector('a[href="/fr/onboarding"]').click()`);
    await waitForPath(amel, "/fr/onboarding");
    expect(await amel.evaluate<boolean>(`${MAIN}.querySelector('input[name=grade][value=baccalaureate]').checked`)).toBe(true);
    await submit(amel, { grade: "freshman" }); // a grade without sections: saved at once
    await waitForPath(amel, "/fr/explorer/freshman");
    await amel.goto(url("/fr/account"));
    await waitForText(amel, "1ère année");
    expect(await text(amel)).not.toContain("Sciences techniques");

    const badr = await studentBrowser();
    await badr.goto(url("/en/sign-in"));
    await submit(badr, { email: "badr@example.test", password: PASSWORD });
    await waitForPath(badr, "/en/explorer/sophomore?section=lettres");
    await badr.goto(url("/en/account"));
    await waitForText(badr, "2nd year · Arts");
  }, 120_000);

  it("sign-in errors, password reset and sign-out", async () => {
    const page = await studentBrowser();
    await page.goto(url("/fr/sign-in"));
    await submit(page, { email: "amel@example.test", password: "wrong password" });
    await waitForText(page, "Adresse e-mail ou mot de passe incorrect.");

    await page.goto(url("/fr/forgot-password"));
    await submit(page, { email: "amel@example.test" });
    await waitForText(page, "un lien pour choisir un nouveau mot de passe est en route");
    await page.goto(lastMail("amel@example.test", "recovery"));
    await waitForPath(page, "/fr/reset-password");
    await submit(page, { password: "a new password", password_confirm: "a new password" });
    await waitForPath(page, "/fr/account?password=updated");
    await waitForText(page, "Ton mot de passe a été modifié.");

    await formReady(page);
    await page.evaluate(`[...${MAIN}.querySelectorAll('button[type=submit]')].find((button) => button.innerText.includes('Se déconnecter')).click()`);
    await waitForPath(page, "/fr");
    await page.goto(url("/fr/account"));
    await waitForPath(page, "/fr/sign-in?next=%2Ffr%2Faccount");
    await submit(page, { email: "amel@example.test", password: "a new password" });
    await waitForPath(page, "/fr/account");
    expect(await here(page)).toBe("/fr/account");
  }, 120_000);

  it("never contacted a real Supabase project", () => {
    expect(server.log()).not.toContain("refusing to contact a real Supabase project");
  });
});
