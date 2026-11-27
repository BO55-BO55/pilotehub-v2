import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";
import { documentsForScope, resolveCourse, subjectsForSection } from "@/lib/catalogue/sections";
import { readCurriculumPlan } from "../support/curriculum-plan";

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ cacheLife: vi.fn(), cacheTag: vi.fn() }));

/**
 * The LIVE catalogue, read through the site's own loaders (src/lib/catalogue/queries.ts) with the
 * publishable key, exactly as the pages read it. Read-only: nothing is written anywhere.
 *
 * It compares every section of 2ème, 3ème and the Bac with the rows of the curriculum-by-section
 * migration, checks that no section shows another section's documents, and lists the documents no
 * section can see (they need a section before students can find them).
 *
 * Fails until supabase/migrations/20261125000100_curriculum_by_section.sql is applied to the project
 * in .env.local (see docs/sections.md). Run: npm run test:live
 */

/** Only the two public variables are read from .env.local; nothing else is loaded. */
function loadPublicEnv() {
  const file = join(process.cwd(), ".env.local");
  if (!existsSync(file)) return;
  for (const line of readFileSync(file, "utf8").split(/\r?\n/)) {
    const match = /^(NEXT_PUBLIC_SUPABASE_URL|NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY)=(.*)$/.exec(line.trim());
    if (match && !process.env[match[1]]) process.env[match[1]] = match[2].trim().replace(/^["']|["']$/g, "");
  }
}
loadPublicEnv();

const configured = Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY);
const PLAN = readCurriculumPlan();
const SUBJECT_ORDER = [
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
  "philosophy",
  "optional-language",
];
const inTaxonomyOrder = (slugs: string[]) => [...slugs].sort((a, b) => SUBJECT_ORDER.indexOf(a) - SUBJECT_ORDER.indexOf(b));

describe.skipIf(!configured)("the live catalogue, through the site's loaders", () => {
  it(`reads the project ${configured ? new URL(process.env.NEXT_PUBLIC_SUPABASE_URL as string).host : ""}`, () => {
    expect(new URL(process.env.NEXT_PUBLIC_SUPABASE_URL as string).host).toMatch(/\.supabase\.co$/);
  });

  for (const grade of ["sophomore", "junior", "baccalaureate"]) {
    it(`${grade}: every section lists exactly the subjects of the Ministry's tables`, async () => {
      const { getGradeCurriculum } = await import("@/lib/catalogue/queries");
      const result = await getGradeCurriculum("fr", grade);
      if (!result.ok || !result.data) throw new Error(`${grade} could not be loaded`);
      const { sections, entries } = result.data;
      const report: string[] = [];
      const mismatches: string[] = [];
      for (const section of sections) {
        const shown = subjectsForSection(entries, sections, section.code);
        const expected = inTaxonomyOrder(PLAN[grade]?.[section.code] ?? []);
        report.push(`  ${section.name}: ${shown.map((s) => s.name).join(", ") || "(none yet)"}`);
        if (JSON.stringify(shown.map((s) => s.slug)) !== JSON.stringify(expected)) {
          mismatches.push(`${section.code}: shows [${shown.map((s) => s.slug).join(", ")}], expected [${expected.join(", ")}]`);
        }
      }
      console.log(`${grade} (live):\n${report.join("\n")}`);
      expect(mismatches, mismatches.join("\n")).toEqual([]);
    });
  }

  it("Bac Sciences techniques lists neither Geography nor Islamic Education, in French and in English", async () => {
    const { getGradeCurriculum } = await import("@/lib/catalogue/queries");
    for (const locale of ["fr", "en"] as const) {
      const result = await getGradeCurriculum(locale, "baccalaureate");
      if (!result.ok || !result.data) throw new Error("Bac could not be loaded");
      const slugs = subjectsForSection(result.data.entries, result.data.sections, "sciences_tech").map((s) => s.slug);
      expect(slugs, locale).toContain("technology");
      expect(slugs, locale).not.toContain("geography");
      expect(slugs, locale).not.toContain("islamic-education");
    }
  });

  it("the Bac sections do not all show one generic list", async () => {
    const { getGradeCurriculum } = await import("@/lib/catalogue/queries");
    const result = await getGradeCurriculum("fr", "baccalaureate");
    if (!result.ok || !result.data) throw new Error("Bac could not be loaded");
    const { sections, entries } = result.data;
    const lists = new Set(sections.map((s) => subjectsForSection(entries, sections, s.code).map((x) => x.slug).join(",")));
    // Mathématiques and Sciences expérimentales share their subjects (their hours differ): 6 distinct lists for 7 sections.
    expect(lists.size).toBe(6);
    for (const section of sections) {
      expect(subjectsForSection(entries, sections, section.code).map((s) => s.slug), section.code).not.toContain("islamic-education");
    }
  });

  it("no Bac section shows another section's documents; documents no section can see are listed", async () => {
    const { getCourse, getCourseDocuments } = await import("@/lib/catalogue/queries");
    const unseen = new Map<string, string>();
    for (const subject of SUBJECT_ORDER) {
      const course = await getCourse("fr", "baccalaureate", subject);
      if (!course.ok || !course.data) continue;
      const documents = await getCourseDocuments("fr", course.data.grade.id, course.data.subject.id);
      if (!documents.ok) throw new Error(`documents of ${subject} could not be loaded`);
      const seen = new Set<string>();
      for (const section of course.data.sections) {
        const scope = resolveCourse(course.data, section.code);
        if (scope.status !== "found") continue;
        for (const doc of documentsForScope(documents.data, scope.scope)) {
          expect(doc.sectionCode === section.code || doc.sectionCode === null, `${doc.title} shown in ${section.code}`).toBe(true);
          seen.add(doc.id);
        }
      }
      for (const doc of documents.data) if (!seen.has(doc.id)) unseen.set(doc.id, `${doc.title} (${subject}, ${doc.typeName})`);
    }
    console.log(
      unseen.size
        ? `Bac documents no section can see (need a section):\n${[...unseen.values()].map((d) => `  - ${d}`).join("\n")}`
        : "Every Bac document is visible in a section.",
    );
  });
});
