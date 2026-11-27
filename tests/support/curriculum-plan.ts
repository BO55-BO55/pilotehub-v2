import { readFileSync } from "node:fs";
import { join } from "node:path";

/** grade slug → section code → subject slugs, as the curriculum-by-section migration writes them. */
export type CurriculumPlan = Record<string, Record<string, string[]>>;

export const CURRICULUM_MIGRATION = "supabase/migrations/20261125000100_curriculum_by_section.sql";

/**
 * The rows of the curriculum-by-section migration, read from the file itself (its
 * `('grade', 'section', array['subject', …])` lines), so tests compare against exactly what the
 * migration creates.
 */
export function readCurriculumPlan(root = process.cwd()): CurriculumPlan {
  const sql = readFileSync(join(root, CURRICULUM_MIGRATION), "utf8");
  const plan: CurriculumPlan = {};
  for (const match of sql.matchAll(/\(\s*'([a-z-]+)',\s*'([a-z_]+)',\s*array\[([^\]]*)\]\s*\)/g)) {
    const [, grade, section, list] = match;
    (plan[grade] ??= {})[section] = [...list.matchAll(/'([a-z-]+)'/g)].map((m) => m[1]);
  }
  return plan;
}
