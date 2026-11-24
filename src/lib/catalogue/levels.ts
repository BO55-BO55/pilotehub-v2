/**
 * Which school level the Explorer shows. Like the course page, the choice lives in the URL
 * (`/explorer?level=secondaire`) and nowhere else. The first level is the default and has no query,
 * so each level has exactly one canonical address. Pure functions: see tests/unit/course-selection.test.ts.
 */

/** The level named by `?level=`, or the first one when absent or unknown. */
export function selectedLevel<T extends { code: string }>(
  levels: T[],
  requested: string | string[] | undefined,
): T | undefined {
  const wanted = Array.isArray(requested) ? requested[0] : requested;
  return levels.find((level) => level.code === wanted) ?? levels[0];
}

/** Canonical path of a level (without a language prefix): "/explorer" for the first, else "/explorer?level=code". */
export function levelHref(levels: Array<{ code: string }>, code: string): string {
  return levels[0]?.code === code ? "/explorer" : `/explorer?level=${encodeURIComponent(code)}`;
}
