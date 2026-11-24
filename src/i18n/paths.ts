import { defaultLocale, isEnabledLocale, type EnabledLocale } from "./config";

/**
 * Locale-aware URL helpers (pure, usable from server and client code).
 * Internal paths are written without a locale ("/explorer/freshman"); these helpers add or swap it.
 */

/** "/explorer" + "fr" → "/fr/explorer"; "/" → "/fr". Query strings and hashes pass through. */
export function localePath(locale: EnabledLocale, path: string): string {
  if (!path.startsWith("/")) throw new Error(`localePath expects an absolute path, got "${path}"`);
  if (path === "/") return `/${locale}`;
  if (path.startsWith("/?") || path.startsWith("/#")) return `/${locale}${path.slice(1)}`;
  return `/${locale}${path}`;
}

/** Splits "/en/explorer?x=1" into { locale: "en", rest: "/explorer?x=1" }; locale is null when absent. */
export function splitLocale(pathname: string): { locale: EnabledLocale | null; rest: string } {
  const match = /^\/([^/?#]+)(\/[^?#]*)?([?#].*)?$/.exec(pathname);
  if (!match || !isEnabledLocale(match[1])) return { locale: null, rest: pathname };
  const rest = `${match[2] ?? ""}${match[3] ?? ""}`;
  return { locale: match[1], rest: rest === "" ? "/" : rest };
}

/** The same page in another language: "/fr/explorer/freshman" + "en" → "/en/explorer/freshman". */
export function switchLocalePath(pathname: string, target: EnabledLocale): string {
  const { rest } = splitLocale(pathname);
  return localePath(target, rest);
}

/** Language a visitor should land on when the URL has none: their saved choice, else French. */
export function preferredLocale(saved: string | undefined | null): EnabledLocale {
  return isEnabledLocale(saved) ? saved : (defaultLocale as EnabledLocale);
}
