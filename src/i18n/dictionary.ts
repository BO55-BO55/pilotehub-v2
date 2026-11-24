import type { Locale } from "./config";
import { defaultLocale } from "./config";
import { en, type Dictionary } from "./dictionaries/en";
import { fr } from "./dictionaries/fr";

const dictionaries: Partial<Record<Locale, Dictionary>> = { fr, en };

/**
 * Dictionary for an explicit locale. Usable anywhere (route handlers, client-side code, tests);
 * Server Components normally call `getDictionary()` from "@/i18n", which reads the locale from
 * the URL. Locales without a dictionary (Arabic, for now) fall back to the default language.
 */
export function dictionaryFor(locale: Locale): Dictionary {
  return dictionaries[locale] ?? dictionaries[defaultLocale] ?? fr;
}

export type { Dictionary };
