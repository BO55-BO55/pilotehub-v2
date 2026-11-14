import { defaultLocale, directionOf, type Locale } from "./config";
import { en, type Dictionary } from "./dictionaries/en";

const dictionaries: Partial<Record<Locale, Dictionary>> = { en };

/**
 * Returns the interface dictionary. Only English ships today; other locales fall
 * back to English until their dictionaries are written and reviewed.
 */
export function getDictionary(locale: Locale = defaultLocale): Dictionary {
  return dictionaries[locale] ?? en;
}

export function getLocaleSettings(locale: Locale = defaultLocale) {
  return { locale, dir: directionOf(locale) } as const;
}

export type { Dictionary, Locale };
