/** Joins class names, skipping falsy values. Small on purpose: no clsx dependency. */
export function cn(...classes: Array<string | false | null | undefined>): string {
  return classes.filter(Boolean).join(" ");
}

/** Formats a byte count the way the Figma document screen does ("412 Ko" in FR, "412 KB" in EN). */
export function formatBytes(bytes: number, locale: "en" | "fr" | "ar" = "en"): string {
  const units = locale === "fr" ? ["o", "Ko", "Mo", "Go"] : ["B", "KB", "MB", "GB"];
  let value = bytes;
  let unit = 0;
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit += 1;
  }
  const rounded = unit === 0 ? Math.round(value) : Math.round(value * 10) / 10;
  return `${new Intl.NumberFormat(locale).format(rounded)} ${units[unit]}`;
}

/** Builds a URL-safe slug; keeps Arabic letters so Arabic titles stay readable. */
export function slugify(input: string): string {
  return input
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
}

/**
 * Fills "{name}" placeholders in a translated template: fill("Page {page} of {total}", { page: 2, total: 4 }).
 * Used where a string must cross from a Server Component to a Client Component (functions cannot).
 */
export function fill(template: string, values: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (match, key: string) => (key in values ? String(values[key]) : match));
}
