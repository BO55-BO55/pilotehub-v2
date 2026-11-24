import { splitLocale } from "@/i18n/paths";

/** Sections of the site that the navigation highlights. Shared by the bottom bar and the desktop header. */
export type NavSection = "home" | "explore" | "faq";

/** Which section a URL belongs to, ignoring the language prefix ("/en/explorer/x" → "explore"). */
export function sectionOf(pathname: string): NavSection | null {
  const { rest } = splitLocale(pathname);
  if (rest === "/") return "home";
  if (rest.startsWith("/explorer") || rest.startsWith("/documents") || rest.startsWith("/search")) return "explore";
  if (rest.startsWith("/faq")) return "faq";
  return null;
}
