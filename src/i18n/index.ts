import { notFound } from "next/navigation";
import { locale as rootLocale } from "next/root-params";
import { directionOf, isEnabledLocale, type EnabledLocale } from "./config";
import { dictionaryFor, type Dictionary } from "./dictionary";
import { localePath } from "./paths";

/**
 * Server-side access to the current language.
 *
 * Every route lives under `app/[locale]`, so `locale` is a root parameter: any Server Component,
 * layout or cached loader can read it without prop drilling (and inside `use cache` it becomes
 * part of the cache key automatically). Not available in Client Components or Route Handlers; those
 * receive the locale as a prop or from `ctx.params`.
 */
export async function getLocale(): Promise<EnabledLocale> {
  const value = await rootLocale();
  if (!isEnabledLocale(value)) notFound();
  return value;
}

export async function getDictionary(): Promise<Dictionary> {
  return dictionaryFor(await getLocale());
}

/** Everything a page usually needs: the locale, its dictionary, and a path builder. */
export async function getI18n() {
  const locale = await getLocale();
  return {
    locale,
    dir: directionOf(locale),
    t: dictionaryFor(locale),
    /** "/explorer" → "/fr/explorer" */
    path: (path: string) => localePath(locale, path),
  };
}

export type { Dictionary, EnabledLocale };
