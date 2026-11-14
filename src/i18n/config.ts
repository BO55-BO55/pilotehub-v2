/**
 * Locale configuration. The interface launches in English (as the live site and
 * the 2.0 Figma screens are in English). Arabic and French are planned; the layout
 * already switches `dir` so RTL works once an Arabic dictionary exists.
 */
export const locales = ["en", "fr", "ar"] as const;
export type Locale = (typeof locales)[number];

export const defaultLocale: Locale = "en";

/** Locales that ship a complete dictionary today. */
export const enabledLocales: readonly Locale[] = ["en"];

export function directionOf(locale: Locale): "ltr" | "rtl" {
  return locale === "ar" ? "rtl" : "ltr";
}

export function isLocale(value: string | undefined | null): value is Locale {
  return !!value && (locales as readonly string[]).includes(value);
}
