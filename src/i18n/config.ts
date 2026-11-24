/**
 * Locale configuration.
 *
 * French is the default student-facing language and English is optional. Arabic is planned (the
 * database already holds Arabic names and the layout switches `dir`), but no Arabic dictionary
 * exists yet, so it is not enabled and has no routes.
 *
 * Every page lives under a locale segment (`/fr/…`, `/en/…`): a language is a URL, so it can be
 * linked, cached, indexed, and switched with a plain link. `src/proxy.ts` sends unprefixed URLs
 * to the visitor's saved language, or French.
 */
export const locales = ["fr", "en", "ar"] as const;
export type Locale = (typeof locales)[number];

export const defaultLocale: Locale = "fr";

/** Locales that ship a complete dictionary and routes today. */
export const enabledLocales = ["fr", "en"] as const satisfies readonly Locale[];
export type EnabledLocale = (typeof enabledLocales)[number];

/** Cookie remembering the language a visitor picked (used only to choose where `/` leads). */
export const LOCALE_COOKIE = "locale";
export const LOCALE_COOKIE_MAX_AGE = 60 * 60 * 24 * 365;

export function directionOf(locale: Locale): "ltr" | "rtl" {
  return locale === "ar" ? "rtl" : "ltr";
}

export function isLocale(value: string | undefined | null): value is Locale {
  return !!value && (locales as readonly string[]).includes(value);
}

export function isEnabledLocale(value: string | undefined | null): value is EnabledLocale {
  return !!value && (enabledLocales as readonly string[]).includes(value);
}
